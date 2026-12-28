import makeWASocket, { useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import 'dotenv/config';

const rules = [
  { match: /^(1|تأكيد|تاكيد)$/i, reply: 'تم تأكيد طلبك ✅ شكرًا ليك!' },
  { match: /^(2|إلغاء|الغاء)$/i, reply: 'تمام، ممكن نعرف سبب الإلغاء؟' },
  { match: /^(3|تعديل)$/i, reply: 'تمام، ابعتلنا التعديل المطلوب وهنراجعه.' },
  { match: /سلام|مرحبا|هاي/i, reply: 'أهلًا بيك 👋 إزاي نقدر نساعدك؟' },
];

async function aiReply(text) {
  if (!process.env.AI_API_KEY) return null;
  const r = await fetch(`${process.env.AI_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.AI_API_KEY}` },
    body: JSON.stringify({ model: process.env.AI_MODEL, messages: [
      { role: 'system', content: process.env.SYSTEM_PROMPT },
      { role: 'user', content: text }] }),
  });
  const j = await r.json();
  return j.choices?.[0]?.message?.content || null;
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({ auth: state });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr) qrcode.generate(qr, { small: true });
    if (connection === 'open') console.log('✅ WhatsApp connected');
    if (connection === 'close' && lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) start();
  });
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0];
    if (!m.message || m.key.fromMe) return;
    const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    if (!text) return;
    const rule = rules.find(r => r.match.test(text.trim()));
    const reply = rule?.reply || await aiReply(text) || 'وصلتنا رسالتك، هنرد عليك قريبًا 🙏';
    await sock.sendMessage(m.key.remoteJid, { text: reply });
  });
}
start();
