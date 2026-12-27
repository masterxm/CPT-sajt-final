import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Building2, Clock, ExternalLink, LoaderCircle, MapPin, RotateCcw, SlidersHorizontal, TrendingDown } from 'lucide-react'

const API = '/.netlify/functions/stanovi'
const FILTERS_KEY = 'cpt-stanovi-filters'
const DAY = 86400000
const HOUR = 3600000

const SOURCES = {
  '4zida':    '4zida',
  kp:         'KupujemProdajem',
  cityexpert: 'City Expert',
  oglasi:     'oglasi.rs',
  halooglasi: 'Halo oglasi',
  nekretnine: 'nekretnine.rs',
}
const DISTRICTS = ['Novi Beograd', 'Bežanija', 'Banovo brdo', 'Zemun', 'Kanarevo brdo', 'Trošarina']
const ROOMS = {
  gars:  { label: 'Garsonjera', test: r => r < 1 },
  one:   { label: '1',          test: r => r >= 1 && r < 1.5 },
  oneH:  { label: '1.5',        test: r => r >= 1.5 && r < 2 },
  two:   { label: '2',          test: r => r >= 2 && r < 2.5 },
  more:  { label: '2.5+',       test: r => r >= 2.5 },
}
const SORTS = {
  newest:    { label: 'Najnoviji',        compare: (a, b) => b.seen - a.seen },
  priceLow:  { label: 'Cena: od najniže', compare: (a, b) => num(a.price, Infinity) - num(b.price, Infinity) },
  priceHigh: { label: 'Cena: od najviše', compare: (a, b) => num(b.price, -Infinity) - num(a.price, -Infinity) },
  bigger:    { label: 'Kvadratura: veći', compare: (a, b) => num(b.m2, -Infinity) - num(a.m2, -Infinity) },
  perM2:     { label: 'Cena po m²',       compare: (a, b) => perM2(a) - perM2(b) },
}
const EMPTY = { minPrice: '', maxPrice: '', minM2: '', rooms: [], districts: [], sources: [], advertiser: 'all', onlyNew: false, sort: 'newest' }

const num = (value, fallback) => (value == null ? fallback : Number(value))
const perM2 = item => (item.price && item.m2 ? item.price / item.m2 : Infinity)

function loadFilters(key) {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(key)) } } catch { return EMPTY }
}

function ago(iso, now) {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60000))
  if (min < 60) return `pre ${min} min`
  if (min < 60 * 24) return `pre ${Math.round(min / 60)} h`
  return `pre ${Math.round(min / 60 / 24)} d`
}

function floorLabel(floor, total) {
  if (floor == null) return null
  const f = floor < 0 ? 'suteren' : floor === 0 ? 'prizemlje' : `${floor}. sprat`
  return total ? `${f} od ${total}` : f
}

function roomsLabel(item) {
  if (item.structure) return item.structure
  if (item.rooms == null) return null
  return item.rooms < 1 ? 'Garsonjera' : `${item.rooms} sobe`
}

// Isti stan na više sajtova: jedna kartica (prvi oglas) sa linkovima na ostale
function groupListings(rows) {
  const byId = new Map(rows.map(row => [row.id, row]))
  const rootOf = row => {
    let current = row
    for (let i = 0; i < 4 && current.duplicate_of && byId.has(current.duplicate_of); i++) current = byId.get(current.duplicate_of)
    return current
  }
  const groups = new Map()
  for (const row of rows) {
    const root = rootOf(row)
    const group = groups.get(root.id) || { ...root, price: num(root.price, null), m2: num(root.m2, null), rooms: num(root.rooms, null), all: [] }
    group.all.push(row)
    groups.set(root.id, group)
  }
  return [...groups.values()].map(group => ({
    ...group,
    seen: Math.min(...group.all.map(row => Date.parse(row.first_seen))),
    sources: group.all.map(row => row.source),
  }))
}

function Chip({ active, onClick, children }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick} style={{ border: `1px solid ${active ? '#7a5230' : 'rgba(110,78,42,0.22)'}`, background: active ? '#7a5230' : 'rgba(255,250,242,0.7)', color: active ? '#fffaf2' : '#7a5230', borderRadius: 100, padding: '6px 12px', fontSize: 13, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      {children}
    </button>
  )
}

function NumberInput({ value, onChange, placeholder, label }) {
  return <input type="number" inputMode="numeric" min="0" value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} aria-label={label} style={{ width: 84, border: '1px solid rgba(110,78,42,0.25)', borderRadius: 8, padding: '7px 9px', background: '#fffaf2', color: '#2a1a0a', fontFamily: 'Inter, sans-serif', fontSize: 14 }} />
}

function FilterRow({ title, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <span className="stanovi-label" style={{ color: '#9b7c5a', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5 }}>{title}</span>
      {children}
    </div>
  )
}

export function ApartmentCard({ item, now, baseline }) {
  const [imageFailed, setImageFailed] = useState(false)
  // oglasi upisani pri prvom pokretanju nisu "novi", iako su viđeni danas
  const isNew = now - item.seen < DAY && item.seen - baseline > HOUR
  const dropped = item.price_before != null && Number(item.price_before) > item.price
  const facts = [item.m2 != null && `${item.m2} m²`, roomsLabel(item), floorLabel(item.floor, item.total_floors)].filter(Boolean)
  const tags = [item.furnished === 'yes' ? 'namešten' : item.furnished === 'semi' ? 'polunamešten' : item.furnished === 'no' ? 'prazan' : null, item.advertiser].filter(Boolean)
  return (
    <motion.article layout initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} style={{ background: '#fffaf2', border: `2px solid ${isNew ? '#5a7a5a' : 'rgba(110,78,42,0.14)'}`, borderRadius: 12, overflow: 'hidden', boxShadow: '0 5px 18px rgba(110,78,42,0.06)', display: 'flex', flexDirection: 'column' }}>
      <a href={item.url} target="_blank" rel="noreferrer" style={{ position: 'relative', display: 'block', height: 180, background: 'linear-gradient(135deg, #dfd4be, #b8a688)' }}>
        {item.image_url && !imageFailed
          ? <img src={item.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Building2 size={52} color="rgba(42,26,10,0.35)" strokeWidth={1.2} /></span>}
        <span style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6 }}>
          {isNew && <span style={{ background: '#5a7a5a', color: '#fff', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontWeight: 900, letterSpacing: 0.5 }}>NOVO</span>}
          {dropped && <span style={{ background: '#b0524a', color: '#fff', borderRadius: 6, padding: '3px 8px', fontSize: 11, fontWeight: 900, display: 'inline-flex', alignItems: 'center', gap: 4 }}><TrendingDown size={12} /> SNIŽENO</span>}
        </span>
      </a>
      <div style={{ padding: '16px 18px 18px', display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
          <strong style={{ color: '#2a1a0a', fontSize: 22 }}>{item.price != null ? `${item.price} €` : 'Cena na upit'}</strong>
          {dropped && <span style={{ color: '#9b7c5a', fontSize: 14, textDecoration: 'line-through' }}>{Number(item.price_before)} €</span>}
          {item.price && item.m2 ? <span style={{ marginLeft: 'auto', color: '#9b7c5a', fontSize: 12 }}>{(item.price / item.m2).toFixed(1)} €/m²</span> : null}
        </div>
        {facts.length > 0 && <div style={{ color: '#5a4630', fontSize: 14, fontWeight: 700 }}>{facts.join(' · ')}</div>}
        <a href={item.url} target="_blank" rel="noreferrer" style={{ color: '#2a1a0a', fontSize: 15, lineHeight: 1.3 }}>{item.title}</a>
        <div style={{ display: 'flex', gap: 6, color: '#8c7458', fontSize: 13, lineHeight: 1.4 }}><MapPin size={15} style={{ flexShrink: 0, marginTop: 1 }} /> {item.location}</div>
        {tags.length > 0 && <div style={{ color: '#9b7c5a', fontSize: 12 }}>{tags.join(' · ')}</div>}
        <div style={{ marginTop: 'auto', paddingTop: 8, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {item.all.map(row => (
            <a key={row.id} href={row.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid rgba(122,82,48,0.25)', borderRadius: 100, padding: '4px 10px', color: '#7a5230', fontSize: 12, fontWeight: 800 }}>
              {SOURCES[row.source] || row.source} <ExternalLink size={12} />
            </a>
          ))}
          <span title="Kad ga je CPT Stanovi prvi put video" style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 4, color: '#9b7c5a', fontSize: 12 }}><Clock size={12} /> {ago(new Date(item.seen).toISOString(), now)}</span>
        </div>
      </div>
    </motion.article>
  )
}

/**
 * Cela strana (filteri + spisak). CPT Stanovi+ je koristi sa svojim API-jem i mapom:
 * renderMap({ items, now, baseline }) se prikazuje iznad spiska, sa istim filtriranim stanovima.
 */
export function StanoviPage({ api = API, filtersKey = FILTERS_KEY, title = 'Stanovi za izdavanje', areas = 'Novi Beograd i Bežanija, Banovo brdo i centar Zemuna', interval = '30 minuta', renderMap }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(() => loadFilters(filtersKey))

  useEffect(() => {
    fetch(api)
      .then(async response => {
        const body = await response.json().catch(() => null)
        if (!body) throw new Error('Servis za stanove ne odgovara. Lokalno pokreni sajt sa "netlify dev" (port 8888) da bi backend funkcija radila.')
        if (!response.ok) throw new Error(body.error || 'Oglasi trenutno ne mogu da se učitaju.')
        setData({ ...body, now: Date.now() }) // jedno "sada" za ceo prikaz (oznake NOVO, "pre X min")
      })
      .catch(err => setError(err.message))
  }, [api])

  useEffect(() => { localStorage.setItem(filtersKey, JSON.stringify(filters)) }, [filters, filtersKey])

  const set = (name, value) => setFilters(current => ({ ...current, [name]: value }))
  const toggle = (name, value) => setFilters(current => ({ ...current, [name]: current[name].includes(value) ? current[name].filter(v => v !== value) : [...current[name], value] }))

  const groups = useMemo(() => groupListings(data?.apartments || []), [data])
  const baseline = useMemo(() => Math.min(...groups.map(group => group.seen)), [groups])
  const presentDistricts = useMemo(() => DISTRICTS.filter(district => groups.some(group => group.district === district)), [groups])
  const presentSources = useMemo(() => Object.keys(SOURCES).filter(source => groups.some(group => group.sources.includes(source))), [groups])

  const visible = useMemo(() => {
    const { minPrice, maxPrice, minM2, rooms, districts, sources, advertiser, onlyNew, sort } = filters
    return groups.filter(item => {
      if (minPrice !== '' && (item.price == null || item.price < Number(minPrice))) return false
      if (maxPrice !== '' && (item.price == null || item.price > Number(maxPrice))) return false
      if (minM2 !== '' && (item.m2 == null || item.m2 < Number(minM2))) return false
      if (rooms.length && (item.rooms == null || !rooms.some(key => ROOMS[key]?.test(item.rooms)))) return false
      if (districts.length && !districts.includes(item.district)) return false
      if (sources.length && !item.sources.some(source => sources.includes(source))) return false
      if (advertiser !== 'all' && item.advertiser !== advertiser) return false
      if (onlyNew && (data.now - item.seen > DAY || item.seen - baseline <= HOUR)) return false
      return true
    }).sort((SORTS[sort] || SORTS.newest).compare)
  }, [groups, filters, data, baseline])

  const active = JSON.stringify(filters) !== JSON.stringify({ ...EMPTY, sort: filters.sort })
  const criteria = data?.criteria
  const heading = { color: '#2a1a0a', fontSize: 22, margin: 0 }

  return (
    <div style={{ minHeight: '100vh', paddingTop: 80, background: 'linear-gradient(135deg, #f7f2ea 0%, #eee4d2 62%, #e7d6ad 100%)' }}>
      <style>{'@keyframes stanovi-spin { to { transform: rotate(360deg) } } .stanovi-spin { animation: stanovi-spin 0.9s linear infinite } .stanovi-label { width: 92px } @media (max-width: 560px) { .stanovi-label { width: 100% } }'}</style>
      <div style={{ maxWidth: 1160, margin: '0 auto', padding: '58px 28px 100px' }}>
        <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} style={{ fontSize: 'clamp(34px, 5vw, 56px)', color: '#2a1a0a', marginBottom: 12 }}>{title}</motion.h1>
        <p style={{ color: '#8c7458', fontSize: 15, lineHeight: 1.6, maxWidth: 760, marginBottom: 6 }}>
          {areas}{criteria ? `, ${criteria.minPrice}–${criteria.maxPrice} € mesečno` : ''}. Oglasi sa 4zida, KupujemProdajem, City Expert, oglasi.rs, Halo oglasa i nekretnine.rs, provera na svakih {interval}.
        </p>
        {data?.lastRunAt && <p style={{ color: '#9b7c5a', fontSize: 13, marginBottom: 6 }}>Poslednja provera {ago(data.lastRunAt, data.now)}.</p>}
        {data?.errors?.length > 0 && <p style={{ color: '#a5604f', fontSize: 13, marginBottom: 6 }}>Pri poslednjoj proveri nije radilo: {data.errors.map(e => e.split(':')[0]).join(', ')}.</p>}

        <section style={{ margin: '30px 0 26px', background: 'rgba(255,250,242,0.78)', border: '1px solid rgba(110,78,42,0.2)', borderRadius: 14, padding: '18px 20px', boxShadow: '0 12px 30px rgba(110,78,42,0.08)', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <SlidersHorizontal size={18} color="#7a5230" />
            <h2 style={{ ...heading, fontSize: 18 }}>Filteri</h2>
            {active && <button type="button" onClick={() => setFilters({ ...EMPTY, sort: filters.sort })} style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6, border: 0, background: 'none', color: '#a5604f', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}><RotateCcw size={14} /> Poništi</button>}
          </div>
          <FilterRow title="Cena €">
            <NumberInput value={filters.minPrice} onChange={v => set('minPrice', v)} placeholder="od" label="Cena od" />
            <span style={{ color: '#9b7c5a' }}>–</span>
            <NumberInput value={filters.maxPrice} onChange={v => set('maxPrice', v)} placeholder="do" label="Cena do" />
          </FilterRow>
          <FilterRow title="Kvadratura">
            <NumberInput value={filters.minM2} onChange={v => set('minM2', v)} placeholder="od m²" label="Kvadratura od" />
          </FilterRow>
          <FilterRow title="Sobe">
            {Object.entries(ROOMS).map(([key, option]) => <Chip key={key} active={filters.rooms.includes(key)} onClick={() => toggle('rooms', key)}>{option.label}</Chip>)}
          </FilterRow>
          <FilterRow title="Deo grada">
            {presentDistricts.map(district => <Chip key={district} active={filters.districts.includes(district)} onClick={() => toggle('districts', district)}>{district}</Chip>)}
          </FilterRow>
          <FilterRow title="Sajt">
            {presentSources.map(source => <Chip key={source} active={filters.sources.includes(source)} onClick={() => toggle('sources', source)}>{SOURCES[source]}</Chip>)}
          </FilterRow>
          <FilterRow title="Oglašivač">
            {[['all', 'Svi'], ['vlasnik', 'Vlasnik'], ['agencija', 'Agencija']].map(([value, label]) => <Chip key={value} active={filters.advertiser === value} onClick={() => set('advertiser', value)}>{label}</Chip>)}
            <span style={{ width: 18 }} />
            <Chip active={filters.onlyNew} onClick={() => set('onlyNew', !filters.onlyNew)}>Samo novi (24 h)</Chip>
          </FilterRow>
        </section>

        {error && <div role="alert" style={{ marginBottom: 24, color: '#8b3e31', background: '#f9e3dc', border: '1px solid #e6b7a9', borderRadius: 10, padding: '12px 14px', maxWidth: 900, fontSize: 14 }}>{error}</div>}

        {data && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            <h2 style={heading}>{visible.length} {visible.length === 1 ? 'stan' : 'stanova'}{visible.length !== groups.length ? <span style={{ color: '#9b7c5a', fontSize: 14, fontWeight: 400 }}> od {groups.length}</span> : null}</h2>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: '#7a5230', fontSize: 13, fontWeight: 700 }}>
              Sortiraj
              <select value={filters.sort} onChange={event => set('sort', event.target.value)} style={{ border: '1px solid rgba(110,78,42,0.25)', borderRadius: 8, padding: '7px 10px', background: '#fffaf2', color: '#2a1a0a', fontFamily: 'Inter, sans-serif' }}>
                {Object.entries(SORTS).map(([key, option]) => <option key={key} value={key}>{option.label}</option>)}
              </select>
            </label>
          </div>
        )}

        {data && renderMap && renderMap({ items: visible, now: data.now, baseline })}

        {visible.length > 0 && <motion.div layout style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 18 }}>{visible.map(item => <ApartmentCard key={item.id} item={item} now={data.now} baseline={baseline} />)}</motion.div>}
        {data && groups.length === 0 && <div style={{ textAlign: 'center', padding: '60px 20px', color: '#9b7c5a' }}>Još nema oglasa. Prva provera se pokreće najviše {interval} posle objave sajta.</div>}
        {data && groups.length > 0 && visible.length === 0 && <div style={{ textAlign: 'center', padding: '60px 20px', color: '#9b7c5a' }}>Nijedan stan ne odgovara filterima.</div>}
        {!data && !error && <div style={{ marginTop: 64, textAlign: 'center', color: '#9b7c5a' }}><LoaderCircle size={30} className="stanovi-spin" /></div>}
      </div>
    </div>
  )
}

export default function CptStanovi() {
  return <StanoviPage />
}
