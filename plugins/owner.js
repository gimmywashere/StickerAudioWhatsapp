const logger = require('../utils/logger');
const { getSetting, setSetting, allowGroup, removeGroup } = require('../config/settings');

const OPTIONS = {
  '#gruppi': {
    key: 'groups',
    on: 'Fatto. Il bot ora funziona nei gruppi.',
    off: 'Fatto. Il bot ora non funziona nei gruppi. Puoi comunque usarlo.',
    status: (on) => `Il bot ${on ? 'funziona' : 'non funziona'} nei gruppi.`,
  },
  '#privato': {
    key: 'private',
    on: 'Fatto. Il bot ora funziona nelle chat private.',
    off: 'Fatto. Il bot ora non funziona nelle chat private. Puoi comunque usarlo.',
    status: (on) => `Il bot ${on ? 'funziona' : 'non funziona'} nelle chat private.`,
  },
};

async function fetchGroups(sock) {
  const all = Object.values(await sock.groupFetchAllParticipating());
  return all
    .map((g) => ({ id: g.id, name: g.subject || 'Senza nome' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

async function listGroups(sock, reply) {
  const groups = await fetchGroups(sock);
  if (!groups.length) return reply('Il bot non è presente in nessun gruppo.');
  const allowed = getSetting('allowedGroups');
  const lines = groups.map((g, i) => `${i + 1}. ${g.name}${allowed.includes(g.id) ? ' ✅' : ''}`);
  let footer = allowed.length
    ? '✅ = il bot funziona lì. Usa "#consenti <numero>" o "#rimuovi <numero>".'
    : 'Il bot funziona in tutti i gruppi. Usa "#consenti <numero>" per limitarlo ai gruppi selezionati.';
  if (getSetting('groups') === false) footer = 'Il bot ora non funziona in nessun gruppo. Usa "#gruppi on" per attivarlo.';
  return reply(`Gruppi in cui è presente il bot:\n${lines.join('\n')}\n\n${footer}`);
}

async function pickGroup(sock, reply, message, isGroup, arg, cmd) {
  if (!arg) {
    if (!isGroup) {
      await reply(`Inserisci il numero del gruppo, per esempio "${cmd} 1". Usa "#listagruppi" per vedere l'elenco.`);
      return null;
    }
    const id = message.key.remoteJid;
    const found = (await fetchGroups(sock)).find((g) => g.id === id);
    return found || { id, name: 'questo gruppo' };
  }
  const n = Number(arg);
  const groups = await fetchGroups(sock);
  if (!Number.isInteger(n) || n < 1 || n > groups.length) {
    await reply('Non esiste un gruppo con quel numero. Usa "#listagruppi" per vedere l\'elenco.');
    return null;
  }
  return groups[n - 1];
}

async function permit(sock, reply, message, isGroup, arg) {
  const group = await pickGroup(sock, reply, message, isGroup, arg, '#consenti');
  if (!group) return;
  const first = !getSetting('allowedGroups').length;
  if (!allowGroup(group.id)) return reply(`"${group.name}" era già consentito.`);
  return reply(first
    ? `Fatto. Il bot ora funziona solo in "${group.name}". Non funzionerà negli altri gruppi.`
    : `Fatto. Il bot funziona anche in "${group.name}".`);
}

async function remove(sock, reply, message, isGroup, arg) {
  const group = await pickGroup(sock, reply, message, isGroup, arg, '#rimuovi');
  if (!group) return;
  if (!removeGroup(group.id)) return reply(`"${group.name}" non era tra i gruppi consentiti.`);
  return reply(getSetting('allowedGroups').length
    ? `Fatto. Il bot ora non funziona in "${group.name}".`
    : `Fatto. Ho rimosso "${group.name}". Nessun gruppo è selezionato, quindi il bot funziona in tutti i gruppi.`);
}

const handler = async (message, sock, reply, isGroup, body) => {
  const [cmd, arg] = body.trim().toLowerCase().split(/\s+/);
  const groupCmd = { '#listagruppi': listGroups, '#consenti': permit, '#rimuovi': remove }[cmd];
  const legacyGroupCmd = { '#listagrupos': listGroups, '#permitir': permit, '#quitar': remove }[cmd];
  const resolvedGroupCmd = groupCmd || legacyGroupCmd;
  if (resolvedGroupCmd) {
    try {
      return await resolvedGroupCmd(sock, reply, message, isGroup, arg);
    } catch (e) {
      logger.error(`Errore in ${cmd}: ${e?.stack || e}`);
      return reply('Non sono riuscito a vedere i gruppi del bot. Riprova.');
    }
  }
  const opt = OPTIONS[cmd] || (
    cmd === '#grupos' ? OPTIONS['#gruppi'] :
    cmd === '#privado' ? OPTIONS['#privato'] :
    null
  );
  if (arg === 'on' || arg === 'off' || arg === 'attiva' || arg === 'disattiva') {
    const enabled = arg === 'on' || arg === 'attiva';
    setSetting(opt.key, enabled);
    return reply(opt[enabled ? 'on' : 'off']);
  }
  return reply(`${opt.status(getSetting(opt.key) !== false)}\nUsa "${cmd} attiva" o "${cmd} disattiva".`);
};

module.exports = {
  command: '#gruppi',
  aliases: ['#privato', '#listagruppi', '#consenti', '#rimuovi', '#grupos', '#privado', '#listagrupos', '#permitir', '#quitar'],
  ownerOnly: true,
  handler,
};
