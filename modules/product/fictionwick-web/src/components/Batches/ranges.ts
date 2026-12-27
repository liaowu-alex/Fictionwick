import type { BatchDetail, Origin, Right, RightInput, UnitRange } from '../../types/batches'

export function sameRange(a: UnitRange, b: UnitRange) {
  return a.origin_id === b.origin_id && a.version === b.version && a.unit_id === b.unit_id &&
    a.start === b.start && a.end === b.end
}

export function active(right: Right) {
  return right.active && (!right.expires_at || Date.parse(right.expires_at) > Date.now())
}

export function matchingRight(doc: BatchDetail, request: RightInput) {
  return doc.rights.find(right => active(right) && right.recipient_id === request.recipient_id &&
    right.origin_id === request.origin_id && right.version === request.version &&
    right.purpose === request.purpose && right.model_id === request.model_id &&
    request.ranges.length > 0 && request.ranges.every(range => right.ranges.some(grant =>
      grant.origin_id === range.origin_id && grant.version === range.version &&
      grant.unit_id === range.unit_id && grant.start <= range.start && grant.end >= range.end)))
}

export function permitted(doc: BatchDetail, request: RightInput) {
  return !!matchingRight(doc, request)
}

// An alias shares units with its original but never shares a grant.
export function unitsFor(doc: BatchDetail, origin: Origin) {
  const byId = new Map(doc.units.map(unit => [unit.unit_id, unit]))
  return origin.unit_ids.flatMap(id => {
    const unit = byId.get(id)
    return unit ? [{ ...unit, range: { ...unit.range, origin_id: origin.origin_id, version: origin.version } }] : []
  })
}

export function locationOf(doc: BatchDetail, range: UnitRange, english = false) {
  const source = doc.origins.find(o => o.origin_id === range.origin_id && o.version === range.version)
  const unit = doc.units.find(u => u.unit_id === range.unit_id)
  if (!source || !unit) return english ? 'Location unverified' : '位置待核'
  const index = source.unit_ids.indexOf(range.unit_id) + 1
  const label = unit.label === 'explicit' ? (english ? 'Chapter' : '显式章节') : (english ? 'Inferred section' : '推定片段')
  return source.origin + ' ' + range.version + '　' + label + ' ' + index + '　[' + range.start + ', ' + range.end + ')'
}
