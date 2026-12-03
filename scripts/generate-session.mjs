/* Run ONCE on your own computer to get a Telegram session string (this is the MTProto login, no bot involved).
   Usage:  TELEGRAM_API_ID=123456 TELEGRAM_API_HASH=abcdef npm run session
   Paste the printed string into Render as TELEGRAM_SESSION. Keep it secret: it is full access to that Telegram account. */
import { createRequire } from 'module';
import readline from 'readline';
const require = createRequire(import.meta.url);
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');

const API_ID = parseInt(process.env.TELEGRAM_API_ID || process.argv[2] || '', 10);
const API_HASH = process.env.TELEGRAM_API_HASH || process.argv[3] || '';
if (!API_ID || !API_HASH) {
  console.error('Usage: TELEGRAM_API_ID=xxx TELEGRAM_API_HASH=xxx npm run session');
  process.exit(1);
}
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = (q) => new Promise((res) => rl.question(q, res));

const client = new TelegramClient(new StringSession(''), API_ID, API_HASH, { connectionRetries: 5 });
await client.start({
  phoneNumber: () => ask('Phone number with country code (e.g. +91...): '),
  password: () => ask('2FA password (press Enter if none): '),
  phoneCode: () => ask('Code Telegram sent you: '),
  onError: (e) => console.error('Auth error:', e),
});
console.log('\nSession string (set it as TELEGRAM_SESSION):\n');
console.log(client.session.save());
console.log('\nKeep it secret.');
rl.close();
await client.disconnect();
process.exit(0);
