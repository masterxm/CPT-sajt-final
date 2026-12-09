import { getDb } from './polovni-motori.js'

// gemini-flash-latest always points at Google's current Flash model; set GEMINI_MODEL to pin one
const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest'
const COLUMNS = 'id, name, kcal, protein, items, use_count, last_used'

const SYSTEM = `You estimate calories and protein for food a person says they ate.

Split the text into meals. Everything eaten together as one dish or one sitting is ONE meal: "a sandwich with eggs, paprika and turkey" is a single meal whose items are the bread, eggs, paprika and turkey. Separate things ("oatmeal for breakfast, later a banana") are separate meals.

For each meal:
- name: short and natural, in the language the person wrote in (e.g. "Sendvič sa jajima, paprikom i ćuretinom").
- items: every ingredient with the amount you assumed (e.g. "2 slices", "100 g"), its kcal (integer) and protein in grams (one decimal).

Use amounts the person gives. When they don't, assume a normal single portion. Use typical nutrition values; do not ask questions.

The person may list meals they saved before. When they describe the same meal, reuse its exact name and its items, scaled if they say they ate more or less of it.`

const ITEM = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    amount: { type: 'string' },
    kcal: { type: 'integer' },
    protein: { type: 'number' },
  },
  required: ['name', 'amount', 'kcal', 'protein'],
}

const SCHEMA = {
  type: 'object',
  properties: {
    meals: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, items: { type: 'array', items: ITEM } },
        required: ['name', 'items'],
      },
    },
  },
  required: ['meals'],
}

const keyOf = name => name.trim().toLowerCase()
const round1 = value => Math.round(value * 10) / 10

// Meal totals are added up here rather than trusted from the model, so they always match the items
function withTotals({ name, items }) {
  return {
    name: name.trim(),
    items,
    kcal: items.reduce((sum, item) => sum + item.kcal, 0),
    protein: round1(items.reduce((sum, item) => sum + item.protein, 0)),
  }
}

async function listMeals(db) {
  const { data, error } = await db.from('nutrition_meals').select(COLUMNS).order('use_count', { ascending: false }).order('last_used', { ascending: false }).limit(200)
  if (error) throw new Error(error.message)
  return data
}

async function estimate(text, saved) {
  const reference = saved.slice(0, 50).map(meal => `- ${meal.name}: ${meal.items.map(item => `${item.amount} ${item.name}`).join(', ')}`).join('\n')
  const content = `${reference ? `Meals I saved before:\n${reference}\n\n` : ''}What I ate:\n${text}`

  const key = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY
  if (!key) throw new Error('The Gemini API key is missing. Set GEMINI_API_KEY in Netlify (free key from aistudio.google.com).')

  let response
  try {
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: content }] }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: SCHEMA, maxOutputTokens: 16000 },
      }),
      signal: AbortSignal.timeout(25000),
    })
  } catch {
    throw new Error('Could not reach Gemini. Try again.')
  }

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = body?.error?.message || `HTTP ${response.status}`
    if (response.status === 429) throw new Error('Gemini free-tier limit reached. Wait a minute (or until tomorrow) and try again.')
    if (response.status === 400 && /api key/i.test(detail)) throw new Error('The Gemini API key is invalid. Check GEMINI_API_KEY in Netlify.')
    if (response.status === 404) throw new Error(`Gemini model "${MODEL}" was not found. Set GEMINI_MODEL to a current model name.`)
    throw new Error(`Gemini error: ${detail}`)
  }

  if (body?.promptFeedback?.blockReason) throw new Error('Gemini declined to estimate this. Try rewording it.')
  const candidate = body?.candidates?.[0]
  if (candidate?.finishReason === 'MAX_TOKENS') throw new Error('That list is too long to estimate at once. Try splitting it up.')
  if (candidate?.finishReason && candidate.finishReason !== 'STOP') throw new Error('Gemini declined to estimate this. Try rewording it.')
  // Thinking models can return thought parts first; the answer is the non-thought text
  const output = candidate?.content?.parts?.filter(part => part.text && !part.thought).map(part => part.text).join('')
  if (!output) throw new Error('Gemini returned no estimate.')
  return JSON.parse(output).meals.filter(meal => meal.items.length).map(withTotals)
}

// Saves or refreshes each meal so it shows up as a one-click button next time
async function remember(db, meals) {
  const byKey = new Map(meals.map(meal => [keyOf(meal.name), meal]))
  const { data: existing, error } = await db.from('nutrition_meals').select('key, use_count').in('key', [...byKey.keys()])
  if (error) throw new Error(error.message)
  const counts = new Map(existing.map(row => [row.key, row.use_count]))
  const now = new Date().toISOString()
  const rows = [...byKey].map(([key, meal]) => ({ key, ...meal, use_count: (counts.get(key) || 0) + 1, last_used: now }))
  const { error: saveError } = await db.from('nutrition_meals').upsert(rows, { onConflict: 'key' })
  if (saveError) throw new Error(saveError.message)
}

export default async request => {
  try {
    const db = getDb()
    if (request.method === 'GET') return Response.json({ saved: await listMeals(db) })

    const body = await request.json()

    // A saved meal was added to today again
    if (request.method === 'PATCH') {
      const { data: row, error } = await db.from('nutrition_meals').select('use_count').eq('id', body.id).single()
      if (error) throw new Error(error.message)
      const { error: updateError } = await db.from('nutrition_meals').update({ use_count: row.use_count + 1, last_used: new Date().toISOString() }).eq('id', body.id)
      if (updateError) throw new Error(updateError.message)
      return Response.json({ saved: await listMeals(db) })
    }

    if (request.method === 'DELETE') {
      const { error } = await db.from('nutrition_meals').delete().eq('id', body.id)
      if (error) throw new Error(error.message)
      return Response.json({ saved: await listMeals(db) })
    }

    const text = String(body.text || '').trim().slice(0, 4000)
    if (!text) return Response.json({ error: 'Write what you ate first.' }, { status: 400 })
    const meals = await estimate(text, await listMeals(db))
    if (meals.length) await remember(db, meals)
    return Response.json({ meals, saved: await listMeals(db) })
  } catch (error) {
    return Response.json({ error: error.message || 'Something went wrong.' }, { status: 502 })
  }
}
