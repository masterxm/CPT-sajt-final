import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import type { Listing, Source } from "../types.js";

/**
 * Oglasi iz email obaveštenja (sajtovi sa zaštitom od botova: Halo oglasi, nekretnine.rs).
 * Svako pokretanje čita mejlove iz poslednjih DAYS dana; već viđeni oglasi se preskaču
 * kroz uobičajeno pamćenje (state.seen), pa mejlove ne treba označavati kao pročitane.
 */
const DAYS = 3;

export interface EmailParser {
  source: string; // ime izvora u porukama/stanju
  from: RegExp; // pošiljalac
  parse(html: string, text: string): Listing[];
}

/** Popravlja tekst koji je UTF-8 pročitan kao Latin-1 ("SaÄuvana" -> "Sačuvana"). */
export function fixMojibake(s: string): string {
  if (!/[ÃÄÅÂ][\x80-\xBF]/.test(s)) return s;
  try {
    const fixed = Buffer.from(s, "latin1").toString("utf8");
    return fixed.includes("�") ? s : fixed;
  } catch {
    return s;
  }
}

/** Linkovi u mejlovima često idu kroz "tracking" adresu; vadi pravu adresu iz parametara. */
export function unwrapLink(href: string): string {
  try {
    const u = new URL(href);
    for (const v of u.searchParams.values()) if (/^https?:\/\//.test(v)) return unwrapLink(v);
    return href;
  } catch {
    return href;
  }
}

/** Svi <a href> iz HTML-a, sa tekstom linka. */
export function links(html: string): { href: string; text: string }[] {
  return [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({
    href: unwrapLink(m[1].replace(/&amp;/g, "&")),
    text: m[2].replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim(),
  }));
}

export function emailSource(parsers: EmailParser[]): Source {
  return {
    name: "email",
    complete: false,
    async fetch() {
      const user = process.env.GMAIL_USER;
      const pass = (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, "");
      if (!user || !pass) return []; // mejl nije podešen - preskoči tiho

      const client = new ImapFlow({
        host: "imap.gmail.com",
        port: 993,
        secure: true,
        auth: { user, pass },
        logger: false,
        socketTimeout: 8000,
      });
      const out: Listing[] = [];
      await client.connect();
      const lock = await client.getMailboxLock("INBOX");
      try {
        const since = new Date(Date.now() - DAYS * 86400_000);
        const uids = (await client.search({ since }, { uid: true })) || [];
        if (uids.length) {
          for await (const msg of client.fetch(uids, { envelope: true, source: true }, { uid: true })) {
            const sender = msg.envelope?.from?.[0]?.address ?? "";
            const parser = parsers.find((p) => p.from.test(sender));
            if (!parser || !msg.source) continue;
            const mail = await simpleParser(msg.source);
            const html = fixMojibake(typeof mail.html === "string" ? mail.html : "");
            const text = fixMojibake(mail.text ?? "");
            out.push(...parser.parse(html, text));
          }
        }
      } finally {
        lock.release();
        await client.logout().catch(() => {});
      }
      return out;
    },
  };
}
