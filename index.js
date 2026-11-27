'use strict';

const fs = require('fs');
const path = require('path');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const logger = require('./utils/logger');
const { getMessageContent } = require('./utils/common');
const { checkRateLimit, rateLimitMessage, HEAVY_COMMANDS, STICKER_COMMANDS } = require('./utils/rateLimit');
const { isOwner, isOwnerMessage, addOwner, OWNERS } = require('./config/owner');
const { isChatAllowed } = require('./config/settings');
const { findLink } = require('./utils/linkMedia');
const { installSoundStickerSupport } = require('./utils/soundSticker');
const { installSendLimiter } = require('./utils/sendLimiter');
const { installGroupCache, cachedGroupMetadata } = require('./utils/groupCache');
const { startTempCleaner } = require('./utils/tempCleaner');
const { installFluentFfmpegQueue, runWithPriority } = require('./utils/ffmpegQueue');
installFluentFfmpegQueue();

const commands = new Map();
for (const name of ['stickers', 'toimg', 'tomp4', 'namesticker', 'recortar', 'owner']) {
  const plugin = require(`./plugins/${name}`);
  for (const c of [plugin.command, ...(plugin.aliases || [])]) commands.set(c, plugin);
}

const AUTH_DIR = path.join(__dirname, 'baileys_auth_info');
const QR_FILE = path.join(__dirname, 'qr.txt');
let pairingNumber = (process.env.PAIRING_NUMBER || '').replace(/\D/g, '');
let pairingAsked = !!pairingNumber;
let sessionReset = false;

function confirmWithEnter(rl) {
  return new Promise((resolve) => {
    const done = (ok) => {
      rl.off('line', onLine);
      rl.off('SIGINT', onCancel);
      resolve(ok);
    };
    const onLine = () => done(true);
    const onCancel = () => {
      rl.setPrompt('');
      rl.write(null, { ctrl: true, name: 'u' });
      done(false);
    };
    rl.on('line', onLine);
    rl.on('SIGINT', onCancel);
    rl.setPrompt('Premi Invio per confermare oppure Ctrl + C per inserire di nuovo. ');
    rl.prompt();
  });
}

function askPairingNumber() {
  if (!process.stdin.isTTY) return Promise.resolve('');
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const question = (q) => new Promise((resolve) => rl.question(q, (a) => resolve(String(a || '').trim())));
  const askMode = async () => {
    console.log('\nCome vuoi collegare il bot?');
    console.log('1. Con un codice');
    console.log('2. Con un QR');
    const mode = await question('Inserisci 1 o 2: ');
    if (mode === '1' || mode === '2') return mode;
    console.log('Opzione non valida.');
    return askMode();
  };
  const askNumber = async () => {
    console.log('\nInserisci il numero WhatsApp del bot senza spazi, incluso il prefisso internazionale.');
    console.log('Esempio: 50212345678 oppure +50212345678.');
    const num = (await question('Numero: ')).replace(/\D/g, '');
    if (num.length >= 8 && num.length <= 15) return confirmNumber(num);
    console.log('Numero non valido. Inseriscilo insieme al prefisso internazionale, per esempio 50212345678 oppure +50212345678.');
    return askNumber();
  };
  const confirmNumber = async (num) => {
    console.log(`\nConfermi che +${num} è il numero che vuoi collegare?`);
    console.log('Se è sbagliato, il codice non funzionerà e dovrai chiudere il bot e ricominciare.');
    return (await confirmWithEnter(rl)) ? num : askNumber();
  };
  return askMode()
    .then((mode) => (mode === '1' ? askNumber() : ''))
    .finally(() => rl.close());
}

function askOwnerNumber() {
  if (!process.stdin.isTTY || OWNERS.length) return Promise.resolve();
  const readline = require('readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nInserisci il tuo numero personale senza spazi, incluso il prefisso internazionale.');
  console.log('Esempio: 50212345678 oppure +50212345678.');
  const ask = () => new Promise((resolve) => {
    rl.question('Numero del proprietario: ', (answer) => {
      const num = String(answer || '').replace(/\D/g, '');
      if (!num) return resolve(ask());
      if (num.length < 8 || num.length > 15) {
        console.log('Numero non valido. Inseriscilo insieme al prefisso internazionale, per esempio 50212345678 oppure +50212345678.');
        return resolve(ask());
      }
      resolve(confirm(num));
    });
  });
  const confirm = async (num) => {
    console.log(`\nConfermi che +${num} è il tuo numero WhatsApp?`);
    console.log('Se non è il tuo numero, il bot non ti riconoscerà come proprietario e dovrai attendere tra i comandi come gli altri.');
    console.log('Chi possiede quel numero potrà anche usare il bot senza limiti.');
    if (!(await confirmWithEnter(rl))) return ask();
    try {
      addOwner(num);
      console.log(`Proprietario salvato: ${num}`);
    } catch (e) {
      console.log(`Impossibile salvare il proprietario: ${e.message}`);
    }
  };
  return ask().finally(() => rl.close());
}

let sock = null;
let connectionInProgress = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let pairingRequested = false;

const sentIds = new Set();
function rememberSent(id) {
  if (!id) return;
  sentIds.add(id);
  if (sentIds.size > 500) sentIds.delete(sentIds.values().next().value);
}

function trackSentMessages(s) {
  const sendMessage = s.sendMessage.bind(s);
  s.sendMessage = async (jid, content, options) => {
    const sent = await sendMessage(jid, content, options);
    rememberSent(sent?.key?.id);
    return sent;
  };
  const relayMessage = s.relayMessage.bind(s);
  s.relayMessage = async (jid, msg, options) => {
    rememberSent(options?.messageId);
    const id = await relayMessage(jid, msg, options);
    rememberSent(id);
    return id;
  };
}

async function handleMessage(message) {
  if (!message?.message) return;
  const fromMe = !!message.key.fromMe;
  if (fromMe && sentIds.has(message.key.id)) return;
  const chatId = message.key.remoteJid;
  if (!chatId || chatId === 'status@broadcast' || chatId.endsWith('@newsletter')) return;

  const body = getMessageContent(message);
  if (!body) return;
  const cmd = body.split(/\s+/, 1)[0].toLowerCase();
  const plugin = commands.get(cmd);
  if (!plugin) return;

  const isGroup = chatId.endsWith('@g.us');
  const senderId = (message.key.participant || chatId).replace(/:\d+@/, '@');
  const owner = fromMe || isOwnerMessage(message.key, senderId);
  if (!owner && (plugin.ownerOnly || !isChatAllowed(isGroup, chatId))) return;

  const reply = async (txt) => {
    try {
      return await sock.sendMessage(chatId, { text: txt }, { quoted: message });
    } catch (err) {
      logger.error(`Errore nella risposta: ${err.message}`);
    }
  };

  const limit = checkRateLimit(senderId, {
    chatId,
    isGroup,
    heavy: HEAVY_COMMANDS.has(cmd) || (STICKER_COMMANDS.has(cmd) && !!findLink(body)),
    sticker: STICKER_COMMANDS.has(cmd),
    exempt: owner,
  });
  if (limit.limited) {
    if (limit.notify) await reply(rateLimitMessage(limit));
    return;
  }

  try {
    const run = () => plugin.handler(message, sock, reply, isGroup, body);
    await (owner ? runWithPriority(run) : run());
  } catch (e) {
    logger.error(`Errore durante l'esecuzione di ${cmd}: ${e?.stack || e}`);
  }
}

async function handleMessagesUpsert({ messages, type }) {
  if (type === 'append' || type === 'prepend') return;
  for (const message of messages || []) {
    try {
      await handleMessage(message);
    } catch (e) {
      logger.error(`Errore nell'elaborazione del messaggio: ${e.message}`);
    }
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(5000 * (2 ** reconnectAttempts), 5 * 60 * 1000);
  reconnectAttempts++;
  logger.info(`Nuovo tentativo di connessione tra ${Math.round(delay / 1000)} secondi.`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectToWhatsApp();
  }, delay);
}

async function connectToWhatsApp() {
  if (connectionInProgress) return;
  connectionInProgress = true;

  try {
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
      makeCacheableSignalKeyStore,
      Browsers,
      proto,
    } = await import('@whiskeysockets/baileys');
    installSoundStickerSupport(proto, logger);

    const baileysLogger = pino({ level: 'silent' });
    let { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    if (!state.creds.registered && !sessionReset) {
      sessionReset = true;
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      ({ state, saveCreds } = await useMultiFileAuthState(AUTH_DIR));
    }
    if (!state.creds.registered && !pairingAsked) {
      pairingAsked = true;
      pairingNumber = await askPairingNumber();
      await askOwnerNumber();
    }
    const { version } = await fetchLatestBaileysVersion();

    const currentSock = makeWASocket({
      version,
      browser: Browsers.ubuntu('Chrome'),
      logger: baileysLogger,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
      },
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 0,
      keepAliveIntervalMs: 10000,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      getMessage: async () => undefined,
      cachedGroupMetadata,
    });
    installSendLimiter(currentSock);
    trackSentMessages(currentSock);
    installGroupCache(currentSock);
    sock = currentSock;

    currentSock.ev.on('creds.update', saveCreds);

    if (!state.creds.registered && !pairingRequested) {
      if (pairingNumber) {
        pairingRequested = true;
        setTimeout(async () => {
          try {
            const code = (await currentSock.requestPairingCode(pairingNumber)).match(/.{1,4}/g).join('-');
            console.log(`\nCodice di collegamento: ${code}`);
            console.log('In WhatsApp: Dispositivi collegati > Collega un dispositivo > Collega con numero di telefono.');
            console.log(`Se WhatsApp indica che il codice non è valido, verifica che il numero +${pairingNumber} sia scritto correttamente.`);
            const startCmd = process.platform === 'win32' ? 'apri avvia.bat' : 'digita: bash avvia.sh';
            console.log(`Se è sbagliato, chiudi il bot con Ctrl+C e riavvialo per inserirlo di nuovo (${startCmd}).`);
            logger.info(`CODICE DI COLLEGAMENTO: ${code}`);
          } catch (e) {
            pairingRequested = false;
            logger.error(`Impossibile richiedere il codice di collegamento: ${e.message}`);
          }
        }, 3000);
      }
    }

    currentSock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
      if (qr && !pairingNumber) {
        qrcode.generate(qr, { small: true });
        try { fs.writeFileSync(QR_FILE, qr); } catch {}
        logger.info('Nuovo QR pronto da scansionare (qr.txt).');
      }

      if (connection === 'close') {
        if (currentSock !== sock) return;
        const error = lastDisconnect?.error;
        const code = error?.output?.statusCode ?? error?.data?.reason ?? error?.statusCode;
        const loggedOut = code === DisconnectReason.loggedOut;
        logger.warn(`Connessione chiusa. Codice: ${code}. Dettagli: ${error?.message || 'nessun dettaglio'}.`);
        if (code === 403) logger.error('Codice 403: WhatsApp ha sospeso questo numero.');
        if (loggedOut) {
          logger.error('Sessione chiusa da WhatsApp. Elimina baileys_auth_info e collegati di nuovo.');
          return;
        }

        if (code === DisconnectReason.restartRequired) reconnectAttempts = 0;

        if (!state.creds.registered) pairingRequested = false;
        scheduleReconnect();
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        try { fs.unlinkSync(QR_FILE); } catch {}
        logger.info('Bot connesso');
        startTempCleaner();
      }
    });

    currentSock.ev.on('messages.upsert', handleMessagesUpsert);
  } catch (error) {
    logger.error(`Impossibile avviare la connessione: ${error?.stack || error}`);
    scheduleReconnect();
  } finally {
    connectionInProgress = false;
  }
}

process.on('unhandledRejection', (r) => logger.error(`Promessa non gestita: ${r?.stack || r}`));
process.on('uncaughtException', (e) => logger.error(`Eccezione non gestita: ${e?.stack || e}`));

connectToWhatsApp();
