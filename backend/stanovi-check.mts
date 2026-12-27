import type { Config } from "@netlify/functions";
import { runCheck } from "./stanovi/lib/check.js";
import { defaultStore } from "./stanovi/lib/stores.js";
import { TelegramNotifier } from "./stanovi/lib/telegram.js";

// CPT Stanovi: na svakih 6 sati pretraži sajtove, sačuvaj oglase (Netlify Blobs, ili Supabase kad je
// STANOVI_STORAGE=supabase) i javi nove na Telegram.
export default async () => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) {
    console.error("Stanovi check: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID nisu podešeni.");
    return Response.json({ error: "Telegram is not configured." }, { status: 500 });
  }
  const started = Date.now();
  try {
    const result = await runCheck(defaultStore(), new TelegramNotifier(token, chat));
    console.log(`Stanovi check (${Date.now() - started} ms):`, JSON.stringify(result));
    return Response.json(result);
  } catch (err) {
    console.error("Stanovi check failed:", err);
    return Response.json({ error: (err as Error).message }, { status: 500 });
  }
};

export const config: Config = {
  // 00:00, 06:00, 12:00, 18:00 UTC (retko, zbog Netlify kredita)
  schedule: "0 */6 * * *",
};
