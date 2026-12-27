import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { X } from 'lucide-react'
import { ApartmentCard } from '../cpt-stanovi'

const BELGRADE = [44.815, 20.4]
// lucide "bed"
const BED = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/></svg>'

const CSS = `
.spm-marker { background: none; border: 0; }
.spm-pin { position: absolute; left: 0; bottom: 0; transform: translate(-50%, -8px); display: flex; align-items: center; gap: 6px;
  padding: 3px 10px 3px 3px; background: #fff; border-radius: 100px; box-shadow: 0 2px 6px rgba(0,0,0,0.3);
  font: 700 14px Inter, sans-serif; color: #2a2a2a; white-space: nowrap; cursor: pointer; transition: transform 0.12s; }
.spm-pin::after { content: ''; position: absolute; left: 50%; bottom: -6px; transform: translateX(-50%);
  border: 6px solid transparent; border-bottom: 0; border-top-color: #fff; }
.spm-ico { display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; background: #e5493a; color: #fff; }
.spm-pin:hover { transform: translate(-50%, -8px) scale(1.08); }
.spm-active .spm-pin { background: #2a1a0a; color: #fff; transform: translate(-50%, -8px) scale(1.12); }
.spm-active .spm-pin::after { border-top-color: #2a1a0a; }
.spm-dot .spm-pin { display: none; }
.spm-dot::before { content: ''; position: absolute; left: -6px; top: -6px; width: 12px; height: 12px; border-radius: 50%;
  background: #e5493a; border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.35); box-sizing: border-box; cursor: pointer; }
.spm-card { position: absolute; top: 12px; right: 12px; z-index: 1000; width: 300px; max-height: calc(100% - 24px); overflow: auto; border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,0.25); }
@media (max-width: 640px) { .spm-card { top: auto; bottom: 12px; left: 12px; right: 12px; width: auto; max-height: 60%; } }
`

// Približna veličina cene na ekranu (px, u odnosu na tačku): za proveru preklapanja
const PIN_W = 92
const PIN_H = 32
const PIN_LIFT = 8

/** Cena koja bi se preklopila sa već prikazanom postaje tačka (markeri su poređani po važnosti). */
function declutter(map, list) {
  const shown = []
  for (const marker of list) {
    const p = map.latLngToContainerPoint(marker.getLatLng())
    const box = { l: p.x - PIN_W / 2, r: p.x + PIN_W / 2, t: p.y - PIN_LIFT - PIN_H, b: p.y - PIN_LIFT }
    const hit = shown.some(o => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)
    if (!hit) shown.push(box)
    marker.getElement()?.classList.toggle('spm-dot', hit)
  }
}

const coordsOf = item => {
  const row = item.lat != null ? item : item.all.find(r => r.lat != null)
  return row ? [Number(row.lat), Number(row.lng)] : null
}

/**
 * Mapa sa cenama (kao na Booking-u); klik na cenu prikazuje karticu stana.
 * Cena koja bi prekrila neku drugu prikazuje se kao tačka, dok se mapa ne uveća.
 */
export default function PriceMap({ items, now, baseline }) {
  const box = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const markers = useRef([])
  const fitted = useRef(false)
  const [selectedId, setSelectedId] = useState(null)

  // Više stanova u istoj ulici dobija iste koordinate: raspoređuju se u malu spiralu da se cene ne preklapaju.
  const pins = useMemo(() => {
    const taken = new Map()
    return items.flatMap(item => {
      const c = coordsOf(item)
      if (!c) return []
      const k = `${c[0].toFixed(5)},${c[1].toFixed(5)}`
      const n = taken.get(k) || 0
      taken.set(k, n + 1)
      const angle = n * 2.4
      const r = 0.00045 * Math.sqrt(n)
      return [{ item, pos: [c[0] + r * Math.sin(angle) * 0.7, c[1] + r * Math.cos(angle)] }]
    })
  }, [items])

  const selected = items.find(item => item.id === selectedId)

  useEffect(() => {
    const m = L.map(box.current, { center: BELGRADE, zoom: 13, scrollWheelZoom: true })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m)
    m.on('click', () => setSelectedId(null))
    m.on('zoomend', () => declutter(m, markers.current))
    map.current = m
    layer.current = L.layerGroup().addTo(m)
    return () => { m.remove(); map.current = null }
  }, [])

  useEffect(() => {
    const group = layer.current
    if (!group) return
    group.clearLayers()
    markers.current = []
    // izabrani stan prvi, da njegova cena uvek bude vidljiva
    const ordered = [...pins].sort((a, b) => (b.item.id === selectedId) - (a.item.id === selectedId))
    for (const { item, pos } of ordered) {
      const icon = L.divIcon({
        className: `spm-marker${item.id === selectedId ? ' spm-active' : ''}`,
        html: `<div class="spm-pin"><span class="spm-ico">${BED}</span>${item.price != null ? `${item.price} €` : '?'}</div>`,
        iconSize: [0, 0],
      })
      const marker = L.marker(pos, { icon, zIndexOffset: item.id === selectedId ? 1000 : 0, title: item.title || '' })
        .on('click', () => setSelectedId(item.id))
        .addTo(group)
      markers.current.push(marker)
    }
    if (!fitted.current && pins.length) {
      // gore više mesta, jer cena stoji iznad tačke
      map.current.fitBounds(L.latLngBounds(pins.map(p => p.pos)), { paddingTopLeft: [30, PIN_H + 30], paddingBottomRight: [30, 20], maxZoom: 15 })
      fitted.current = true
    }
    declutter(map.current, markers.current)
  }, [pins, selectedId])

  const missing = items.length - pins.length

  return (
    <div style={{ marginBottom: 26 }}>
      <style>{CSS}</style>
      <div style={{ position: 'relative', zIndex: 0, height: 'min(620px, 70vh)', borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(110,78,42,0.2)', boxShadow: '0 12px 30px rgba(110,78,42,0.08)' }}>
        <div ref={box} style={{ position: 'absolute', inset: 0 }} />
        {selected && (
          <div className="spm-card">
            <button type="button" aria-label="Zatvori" onClick={() => setSelectedId(null)} style={{ position: 'absolute', top: 8, right: 8, zIndex: 2, width: 30, height: 30, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,0.92)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 4px rgba(0,0,0,0.25)' }}>
              <X size={16} />
            </button>
            <ApartmentCard key={selected.id} item={selected} now={now} baseline={baseline} />
          </div>
        )}
      </div>
      {missing > 0 && (
        <p style={{ color: '#9b7c5a', fontSize: 13, marginTop: 8 }}>
          {missing} {missing === 1 ? 'stan još nije' : 'stanova još nije'} na mapi (lokacija se traži postepeno ili je nepoznata). Svi su u spisku ispod.
        </p>
      )}
    </div>
  )
}
