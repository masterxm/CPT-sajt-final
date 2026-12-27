import { StanoviPage } from '../cpt-stanovi'
import PriceMap from './PriceMap'

// CPT Stanovi+: isto kao CPT Stanovi, ali do 700 € mesečno i sa mapom cena.
export default function CptStanoviPlus() {
  return (
    <StanoviPage
      api="/.netlify/functions/stanovi-plus"
      filtersKey="cpt-stanovi-plus-filters"
      title="Stanovi za izdavanje+"
      areas="Novi Beograd i Bežanija, Banovo brdo, centar Zemuna, Kanarevo brdo i Trošarina"
      interval="6 sati"
      renderMap={props => <PriceMap {...props} />}
    />
  )
}
