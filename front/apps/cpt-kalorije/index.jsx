import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Flame, LoaderCircle, Plus, Sparkles, Trash2, X } from 'lucide-react'

const API = '/.netlify/functions/kalorije'
const STORAGE_KEY = 'cpt-kalorije-today'

const colors = { ink: '#2a1a0a', soft: '#9b7c5a', accent: '#7a5230', card: '#fffaf2', border: 'rgba(110,78,42,0.14)' }
const heading = { color: colors.ink, fontSize: 22, margin: '0 0 14px' }

function todayDate() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

// Today's meals live in this browser and start empty on a new day
function loadToday() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return stored?.date === todayDate() ? stored.meals : []
  } catch {
    return []
  }
}

const formatProtein = value => `${Math.round(value * 10) / 10} g`

function Total({ label, value, unit }) {
  return (
    <div style={{ flex: '1 1 200px', background: colors.card, border: `1px solid ${colors.border}`, borderRadius: 14, padding: '20px 24px', boxShadow: '0 8px 24px rgba(110,78,42,0.08)' }}>
      <div style={{ color: colors.soft, fontSize: 13, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>{label}</div>
      <div style={{ color: colors.ink, fontSize: 'clamp(34px, 5vw, 48px)', fontWeight: 900, lineHeight: 1 }}>
        {value}<span style={{ fontSize: 18, fontWeight: 700, color: colors.soft, marginLeft: 6 }}>{unit}</span>
      </div>
    </div>
  )
}

function MealCard({ meal, onRemove }) {
  return (
    <motion.article layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} style={{ background: colors.card, border: `1px solid ${colors.border}`, borderRadius: 12, padding: '16px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
        <h3 style={{ color: colors.ink, fontSize: 17, lineHeight: 1.3, margin: 0, flex: 1 }}>{meal.name}</h3>
        <strong style={{ color: colors.accent, fontSize: 15, whiteSpace: 'nowrap' }}>{meal.kcal} kcal · {formatProtein(meal.protein)}</strong>
        <button type="button" aria-label="Remove meal" onClick={() => onRemove(meal.uid)} style={{ border: 0, background: 'none', color: '#a5604f', cursor: 'pointer', padding: 2, display: 'inline-flex' }}><X size={17} /></button>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, color: colors.soft }}>
        <tbody>
          {meal.items.map((item, index) => (
            <tr key={index} style={{ borderTop: `1px solid ${colors.border}` }}>
              <td style={{ padding: '6px 0' }}>{item.name} <span style={{ opacity: 0.75 }}>({item.amount})</span></td>
              <td style={{ padding: '6px 0', textAlign: 'right', whiteSpace: 'nowrap' }}>{item.kcal} kcal</td>
              <td style={{ padding: '6px 0 6px 14px', textAlign: 'right', whiteSpace: 'nowrap', width: 60 }}>{formatProtein(item.protein)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </motion.article>
  )
}

function SavedMeal({ meal, onAdd, onDelete }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', background: 'rgba(255,250,242,0.7)', border: `1px solid ${colors.border}`, borderRadius: 100 }}>
      <button type="button" onClick={() => onAdd(meal)} title={meal.items.map(item => `${item.amount} ${item.name}`).join(', ')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', cursor: 'pointer', padding: '8px 4px 8px 13px', color: colors.ink, fontSize: 13, fontWeight: 700 }}>
        <Plus size={14} color={colors.accent} />{meal.name}<span style={{ color: colors.soft, fontWeight: 600 }}>· {meal.kcal} kcal</span>
      </button>
      <button type="button" aria-label={`Forget ${meal.name}`} onClick={() => onDelete(meal)} style={{ border: 0, background: 'none', cursor: 'pointer', padding: '8px 11px 8px 4px', color: '#b9a78b', display: 'inline-flex' }}><X size={13} /></button>
    </div>
  )
}

export default function CptKalorije() {
  const [text, setText] = useState('')
  const [meals, setMeals] = useState(loadToday)
  const [saved, setSaved] = useState([])
  const [status, setStatus] = useState('ready')
  const [error, setError] = useState('')

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayDate(), meals }))
  }, [meals])

  const request = async (method, payload) => {
    const response = await fetch(API, payload ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : { method })
    const body = await response.json().catch(() => null)
    if (!body) throw new Error('The calorie service did not respond. Run the site with "netlify dev" (port 8888) so the backend function is available.')
    if (!response.ok) throw new Error(body.error || 'Something went wrong.')
    return body
  }

  useEffect(() => {
    request('GET').then(body => setSaved(body.saved)).catch(err => setError(err.message))
  }, [])

  const addMeals = newMeals => setMeals(current => [...current, ...newMeals.map(meal => ({ ...meal, uid: crypto.randomUUID() }))])

  const analyze = async event => {
    event.preventDefault()
    if (!text.trim()) return
    setStatus('loading'); setError('')
    try {
      const body = await request('POST', { text })
      addMeals(body.meals); setSaved(body.saved); setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setStatus('ready')
    }
  }

  const addSaved = meal => {
    addMeals([{ name: meal.name, kcal: meal.kcal, protein: Number(meal.protein), items: meal.items }])
    request('PATCH', { id: meal.id }).then(body => setSaved(body.saved)).catch(() => {})
  }

  const forget = async meal => {
    if (!window.confirm(`Forget "${meal.name}"? It won't be offered as a quick meal anymore.`)) return
    try {
      setSaved((await request('DELETE', { id: meal.id })).saved)
    } catch (err) {
      setError(err.message)
    }
  }

  const removeMeal = uid => setMeals(current => current.filter(meal => meal.uid !== uid))
  const totalKcal = meals.reduce((sum, meal) => sum + meal.kcal, 0)
  const totalProtein = meals.reduce((sum, meal) => sum + meal.protein, 0)
  const loading = status === 'loading'

  return (
    <div style={{ minHeight: '100vh', paddingTop: 80, background: 'linear-gradient(135deg, #f7f2ea 0%, #eee4d2 62%, #ecd2b8 100%)' }}>
      <div style={{ maxWidth: 900, margin: '0 auto', padding: '58px 28px 100px' }}>
        <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} style={{ fontSize: 'clamp(34px, 5vw, 56px)', color: colors.ink, marginBottom: 28 }}>Kalorije danas</motion.h1>

        <section style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 34 }}>
          <Total label="Calories" value={totalKcal} unit="kcal" />
          <Total label="Protein" value={Math.round(totalProtein)} unit="g" />
        </section>

        <form onSubmit={analyze} style={{ background: 'rgba(255,250,242,0.78)', border: '1px solid rgba(110,78,42,0.2)', borderRadius: 12, padding: 10, boxShadow: '0 12px 30px rgba(110,78,42,0.08)' }}>
          <textarea value={text} onChange={event => setText(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) analyze(event) }} rows={4} placeholder="What did you eat? e.g. Ovsena kaša sa bananom za doručak, sendvič sa jajima, paprikom i ćuretinom za ručak, 2 jabuke" aria-label="What you ate" style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', border: 0, outline: 0, background: 'transparent', color: colors.ink, padding: '8px 8px', fontFamily: 'Inter, sans-serif', fontSize: 15, lineHeight: 1.5 }} />
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" disabled={loading || !text.trim()} style={{ display: 'inline-flex', alignItems: 'center', gap: 7, border: 0, borderRadius: 8, padding: '11px 17px', background: colors.accent, color: colors.card, fontWeight: 800, cursor: loading ? 'wait' : 'pointer', opacity: !text.trim() && !loading ? 0.6 : 1 }}>
              {loading ? <LoaderCircle size={16} className="cpt-spin" /> : <Sparkles size={16} />} {loading ? 'Estimating…' : 'Estimate'}
            </button>
          </div>
        </form>

        {error && <div role="alert" style={{ marginTop: 18, color: '#8b3e31', background: '#f9e3dc', border: '1px solid #e6b7a9', borderRadius: 10, padding: '12px 14px', fontSize: 14 }}>{error}</div>}

        {saved.length > 0 && (
          <section style={{ marginTop: 30 }}>
            <h2 style={heading}>Quick add</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {saved.map(meal => <SavedMeal key={meal.id} meal={meal} onAdd={addSaved} onDelete={forget} />)}
            </div>
          </section>
        )}

        <section style={{ marginTop: 36 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <h2 style={heading}>Today's meals · {meals.length}</h2>
            {meals.length > 0 && <button type="button" onClick={() => window.confirm("Clear today's meals?") && setMeals([])} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', color: '#a5604f', cursor: 'pointer', fontSize: 13, fontWeight: 700, marginBottom: 14 }}><Trash2 size={15} /> Clear day</button>}
          </div>
          {meals.length === 0
            ? <div style={{ textAlign: 'center', padding: '50px 20px', color: colors.soft }}><Flame size={30} style={{ opacity: 0.5, marginBottom: 8 }} /><div>Nothing logged yet today.</div></div>
            : <div style={{ display: 'grid', gap: 12 }}><AnimatePresence>{meals.map(meal => <MealCard key={meal.uid} meal={meal} onRemove={removeMeal} />)}</AnimatePresence></div>}
        </section>
      </div>
    </div>
  )
}
