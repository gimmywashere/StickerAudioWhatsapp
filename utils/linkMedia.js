'use strict';

// Downloads the video/image from a link (TikTok, Facebook, X)
// with yt-dlp and calculates the crop so the sticker stays centered.

const { execFile } = require('child_process');
const { existsSync } = require('fs');
const path = require('path');
const { filepathTemp } = require('./common');
const { resolveFfmpegPath } = require('./ffmpegBin');
const { execFfmpeg } = require('./ffmpegQueue');

const URL_RE = /https?:\/\/[^\s<>"“”]+/i;
const MAX_DOWNLOAD = '50M';
const MAX_LINK_SECONDS = 120;
const DOWNLOAD_TIMEOUT_MS = 90 * 1000;
const CROPDETECT_TIMEOUT_MS = 30 * 1000;
const BORDER_MIN_PX = 8; // less than this does not count as a border
const TOP_BIAS = 0.2; // 0 = pegado arriba, 0.5 = centro exacto
const ALLOWED_HOSTS = [
  'tiktok.com',
  'facebook.com', 'fb.com', 'fb.watch',
  'x.com', 'twitter.com',
];
const SITES_TEXT = 'TikTok, Facebook, or X';
const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);
const MISSING_MSG = 'yt-dlp non è installato; non posso ancora scaricare i link.';
let ytDlpMissing = false;

function isYtDlpMissing() {
  return ytDlpMissing;
}

/** yt-dlp path: YTDLP_PATH, the project bin/yt-dlp, or the system executable. */
function ytDlpPath() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const local = path.join(__dirname, '..', 'bin', 'yt-dlp');
  return existsSync(local) ? local : 'yt-dlp';
}

execFile(ytDlpPath(), ['--version'], { timeout: 30 * 1000 }, (err) => {
  if (err?.code === 'ENOENT') ytDlpMissing = true;
});

function isAllowedLink(url) {
  let host;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return ALLOWED_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Primer link http(s) del texto, o null. */
function findLink(text) {
  const m = String(text || '').match(URL_RE);
  return m ? m[0] : null;
}

/**
 * Removes the link and the words "full" or "completo" from the message.
 * @returns {{ body: string, full: boolean }} cleaned body (still starts with the command) and whether the full video was requested
 */
function parseLinkBody(text) {
  const noLink = String(text || '').replace(URL_RE, ' ');
  const full = /(^|\s)(full|completo)(\s|$)/i.test(noLink);
  const body = noLink.replace(/(^|\s)(full|completo)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
  return { body, full };
}

function run(runner, bin, args, timeout) {
  return new Promise((resolve, reject) => {
    runner(bin, args, { timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = String(stderr || '');
        return reject(err);
      }
      resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
    });
  });
}

function downloadError(err) {
  const msg = `${err.stderr || ''} ${err.message || ''}`.toLowerCase();
  const e = new Error(`yt-dlp: ${(err.stderr || err.message || '').trim().slice(-300)}`);
  if (err.code === 'ENOENT') {
    ytDlpMissing = true;
    e.userMsg = MISSING_MSG;
  }
  else if (err.code === 101) e.userMsg = 'Quel video supera i 2 minuti. Usane uno più breve.';
  else if (err.killed) e.userMsg = 'Il download del link ha impiegato troppo tempo. Prova con un altro.';
  else if (msg.includes('max-filesize') || msg.includes('larger than max')) e.userMsg = 'Quel video supera i 50 MB.';
  else if (msg.includes('private') || msg.includes('login') || msg.includes('cookies')) e.userMsg = 'Quel video è privato o richiede l\'accesso.';
  else if (msg.includes('unsupported url')) e.userMsg = `Non riconosco quel link. Prova con ${SITES_TEXT}.`;
  else e.userMsg = 'Non sono riuscito a scaricare quel link. Assicurati che sia pubblico e riprova.';
  return e;
}

/**
 * Downloads the link to a temporary file.
 * @returns {Promise<{ file: string, isVideo: boolean }>}
 */
async function downloadLink(url) {
  if (!/^https?:\/\//i.test(url)) throw Object.assign(new Error('invalid link'), { userMsg: 'Quel link non è valido.' });
  if (!isAllowedLink(url)) {
    throw Object.assign(new Error(`site not allowed: ${url}`), { userMsg: `Quel sito non è consentito. Usa ${SITES_TEXT}.` });
  }
  const base = filepathTemp('stk_link', '');
  const args = [
    '--no-playlist', '--no-warnings', '--no-progress',
    '-f', 'b', '-S', 'res:540',
    '-N', '4',
    '--max-filesize', MAX_DOWNLOAD,
    '--break-match-filters', `duration <=? ${MAX_LINK_SECONDS}`,
    '--ffmpeg-location', resolveFfmpegPath(),
    '-o', `${base}.%(ext)s`,
    '--print', 'after_move:filepath', '--no-simulate',
    '--', url,
  ];
  let out;
  try {
    out = await run(execFile, ytDlpPath(), args, DOWNLOAD_TIMEOUT_MS);
  } catch (err) {
    throw downloadError(err);
  }
  const file = out.stdout.trim().split('\n').pop()?.trim();
  if (!file) {
    throw Object.assign(new Error('yt-dlp did not download the file (larger than --max-filesize)'), { userMsg: 'Quel video supera i 50 MB.' });
  }
  if (!existsSync(file)) {
    throw Object.assign(new Error('yt-dlp left no file'), { userMsg: 'Non sono riuscito a scaricare quel link.' });
  }
  const ext = path.extname(file).slice(1).toLowerCase();
  return { file, isVideo: !IMAGE_EXTS.has(ext) };
}

/**
 * Detects black borders/bars with cropdetect during the first seconds.
 * @returns {Promise<string|null>} filter "crop=w:h:x:y" or null if there are no borders
 */
async function detectBorders(file) {
  try {
    const { stderr } = await run(execFfmpeg, resolveFfmpegPath(), [
      '-hide_banner', '-t', '4', '-i', file, '-vf', 'cropdetect=limit=24:round=2:reset=0', '-an', '-f', 'null', '-',
    ], CROPDETECT_TIMEOUT_MS);
    const all = [...stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)];
    if (!all.length) return null;
    const [, w, h, x, y] = all[all.length - 1].map(Number);
    if (w < 32 || h < 32) return null; // nearly all-black video: better not to crop
    const src = stderr.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
    if (src && Number(src[1]) - w <= BORDER_MIN_PX && Number(src[2]) - h <= BORDER_MIN_PX) return null; // no real borders
    return `crop=${w}:${h}:${x}:${y}`;
  } catch {
    return null;
  }
}

/**
 * Pre-filter before sticker scaling: removes borders and, unless "full" is requested,
 * crops a square. Horizontal videos stay centered; vertical videos are shifted
 * toward the top (TOP_BIAS) because faces are usually there.
 */
async function buildLinkFilter(file, full) {
  const parts = [];
  const borders = await detectBorders(file);
  if (borders) parts.push(borders);
  if (!full) parts.push(`crop='min(iw,ih)':'min(iw,ih)':'(iw-ow)/2':'(ih-oh)*${TOP_BIAS}'`);
  return parts.join(',') || null;
}

module.exports = { findLink, isAllowedLink, parseLinkBody, downloadLink, buildLinkFilter, isYtDlpMissing, MISSING_MSG };
