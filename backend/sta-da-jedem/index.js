import { getDb } from "../polovni-motori.js";
import { supabaseStore } from "./lib/store.js";
import { blobsStore } from "./lib/blobs-store.js";
import { createApi } from "./lib/api.js";

// Šta da jedem?: grupe, glasanje i igra za stranu /apps/sta-da-jedem.
// Podaci su u Netlify Blobs i nestaju 24h posle poslednje izmene grupe.
// Za trajnu bazu: pokreni supabase/sta-da-jedem.sql i na Netlify-ju stavi SDJ_STORAGE=supabase.
const useSupabase = process.env.SDJ_STORAGE?.toLowerCase() === "supabase";
const BASE = "/api/sta-da-jedem";
let handle;

export default async (request, context) => {
  try {
    // Blobs store se pravi za svaki zahtev, jer pristup koji Netlify daje funkciji ističe
    const api = useSupabase ? (handle ??= createApi(supabaseStore(getDb()))) : createApi(blobsStore());
    return await api(request, new URL(request.url).pathname.slice(BASE.length), context.ip);
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Grupe trenutno ne rade jer baza nije podešena." }, { status: 503 });
  }
};

// Netlify ovo čita bez izvršavanja koda, pa putanja mora da bude napisana doslovno.
export const config = { path: "/api/sta-da-jedem/*" };
