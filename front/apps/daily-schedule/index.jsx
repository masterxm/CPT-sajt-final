import { useState, useEffect, useRef } from 'react'
import { Palette, Pencil } from 'lucide-react'

const COLORS = ['#fcba03', '#ebebeb', '#0e8f2c', '#4e8ebf', '#3d1670', '#c272ba']
const LIGHT = ['#fcba03', '#ebebeb', '#c272ba']
const SLOTS = [9, 11, 13, 15, 17, 19, 21, 23]
const STORAGE_KEY = 'daily-schedule'
const AUTH_KEY = 'daily-schedule-auth'

const hourLabel = h => String(h % 24).padStart(2, '0')

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {} } catch { return {} }
}

// ── Login ──────────────────────────────────────────────────────────────────
function Login({ onLogin }) {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [error, setError] = useState(false)

  const submit = e => {
    e.preventDefault()
    if (user === 'admin' && pass === 'password') onLogin()
    else setError(true)
  }

  const input = {
    width: '100%', padding: '16px 18px', borderRadius: 12, boxSizing: 'border-box',
    border: `1px solid ${error ? '#c0392b' : '#ccc'}`, fontSize: 20, outline: 'none',
  }

  return (
    <form onSubmit={submit} style={{ width: 380, maxWidth: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <input style={input} placeholder="Username" value={user} autoFocus
        onChange={e => { setUser(e.target.value); setError(false) }} />
      <input style={input} placeholder="Password" type="password" value={pass}
        onChange={e => { setPass(e.target.value); setError(false) }} />
      <button type="submit" style={{
        padding: '16px', borderRadius: 12, border: 'none', background: '#222',
        color: '#fff', fontSize: 20, fontWeight: 600, cursor: 'pointer',
      }}>Login</button>
    </form>
  )
}

// ── Jedan blok od 2 sata ───────────────────────────────────────────────────
function Slot({ start, value, onChange }) {
  const [hover, setHover] = useState(false)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value.label || '')
  const ref = useRef(null)

  // Zatvori paletu klikom van kartice
  useEffect(() => {
    if (!picking) return
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setPicking(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [picking])

  const saveLabel = () => {
    onChange({ ...value, label: draft.trim() })
    setEditing(false)
  }

  const color = value.color
  const textColor = !color || LIGHT.includes(color) ? '#222' : '#fff'
  const iconBtn = {
    flex: 1, height: '100%', border: 'none', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'transparent', color: textColor,
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '18px 0', borderBottom: '3px solid #222' }}>
      <div style={{ width: 52, fontSize: 34, lineHeight: 1.5, textAlign: 'right', color: '#222' }}>
        <div>{start}</div>
        <div>{hourLabel(start + 1)}</div>
      </div>

      <div
        ref={ref}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          position: 'relative', width: 320, height: 100, borderRadius: 14,
          border: color ? '4px solid #222' : '3px dashed #bbb',
          background: color || 'transparent',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxSizing: 'border-box',
        }}
      >
        {editing ? (
          <input
            autoFocus value={draft}
            onChange={e => setDraft(e.target.value)}
            onBlur={saveLabel}
            onKeyDown={e => {
              if (e.key === 'Enter') saveLabel()
              if (e.key === 'Escape') { setDraft(value.label || ''); setEditing(false) }
            }}
            style={{
              width: '80%', border: 'none', outline: 'none', background: 'transparent',
              textAlign: 'center', fontSize: 26, fontWeight: 700, color: textColor,
            }}
          />
        ) : (
          <span style={{ fontSize: 26, fontWeight: 700, color: textColor, padding: '0 14px', visibility: hover ? 'hidden' : 'visible', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {value.label}
          </span>
        )}

        {hover && !editing && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', gap: 4, borderRadius: 10, overflow: 'hidden' }}>
            <button style={iconBtn} onClick={() => setPicking(p => !p)}><Palette size={40} /></button>
            <button style={iconBtn} onClick={() => { setDraft(value.label || ''); setEditing(true); setPicking(false) }}>
              <Pencil size={36} />
            </button>
          </div>
        )}

        {picking && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, marginTop: 10, zIndex: 10,
            display: 'flex', gap: 10, padding: 14, background: '#fff', borderRadius: 14,
            boxShadow: '0 4px 14px rgba(0,0,0,0.18)',
          }}>
            {COLORS.map(c => (
              <button key={c} onClick={() => { onChange({ ...value, color: c }); setPicking(false) }} style={{
                width: 48, height: 48, borderRadius: '50%', background: c, cursor: 'pointer',
                border: c === color ? '4px solid #222' : '2px solid #ccc',
              }} />
            ))}
            <button title="Clear" onClick={() => { onChange({ ...value, color: null }); setPicking(false) }} style={{
              width: 48, height: 48, borderRadius: '50%', background: '#fff', cursor: 'pointer',
              border: '2px dashed #999', color: '#999', fontSize: 26, lineHeight: 1,
            }}>×</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Stranica ───────────────────────────────────────────────────────────────
export default function DailySchedule() {
  const [authed, setAuthed] = useState(() => localStorage.getItem(AUTH_KEY) === '1')
  const [slots, setSlots] = useState(load)

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify(slots)) }, [slots])

  const login = () => { localStorage.setItem(AUTH_KEY, '1'); setAuthed(true) }
  const update = start => v => setSlots(s => ({ ...s, [start]: v }))

  const column = list => (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {list.map(h => <Slot key={h} start={h} value={slots[h] || {}} onChange={update(h)} />)}
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#fff', paddingTop: 80 }}>
      <div style={{ padding: '60px 28px 80px' }}>
        {authed ? (
          <div style={{ display: 'flex', justifyContent: 'center', gap: 140, flexWrap: 'wrap' }}>
            {column(SLOTS.slice(0, 4))}
            {column(SLOTS.slice(4))}
          </div>
        ) : (
          <Login onLogin={login} />
        )}
      </div>
    </div>
  )
}
