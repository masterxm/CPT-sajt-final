/**
 * CPT Stanovi - pomoćna skripta: prikazuje poslednje mejlove u sandučetu i snima mejlove sa sajtova za analizu.
 *   npx tsx backend/stanovi/scripts/mail-inspect.ts <folder-za-snimanje>
 */
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { mkdirSync, writeFileSync } from "node:fs";

process.loadEnvFile(".env");
const outDir = process.argv[2];
if (outDir) mkdirSync(outDir, { recursive: true });

const client = new ImapFlow({
  host: "imap.gmail.com",
  port: 993,
  secure: true,
  auth: { user: process.env.GMAIL_USER!, pass: (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, "") },
  logger: false,
});

await client.connect();
console.log("Prijava OK.");
for (const box of ["INBOX", "[Gmail]/Spam"]) {
  try {
    const st = await client.status(box, { messages: true });
    console.log(`${box}: ${st ? st.messages : "?"} poruka`);
  } catch (e) {
    console.log(`${box}: ${(e as Error).message}`);
  }
}

const lock = await client.getMailboxLock("INBOX");
try {
  const total = (client.mailbox && client.mailbox.exists) || 0;
  const from = Math.max(1, total - 40);
  let n = 0;
  for await (const msg of client.fetch(`${from}:*`, { uid: true, envelope: true, source: true })) {
    const sender = msg.envelope?.from?.[0]?.address ?? "?";
    console.log(`#${msg.uid}  ${String(msg.envelope?.date ?? "")}  ${sender}  |  ${msg.envelope?.subject}`);
    if (outDir && /halooglasi|nekretnine/i.test(sender) && msg.source) {
      const parsed = await simpleParser(msg.source);
      const base = `${outDir}/${msg.uid}-${sender.replace(/[^a-z0-9.@-]/gi, "_")}`;
      writeFileSync(`${base}.html`, typeof parsed.html === "string" ? parsed.html : "");
      writeFileSync(`${base}.txt`, parsed.text ?? "");
      n++;
    }
  }
  if (outDir) console.log(`\nSnimljeno mejlova sa sajtova: ${n} u ${outDir}`);
} finally {
  lock.release();
}
await client.logout();
