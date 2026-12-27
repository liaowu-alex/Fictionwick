// Server times are UTC. Render in the reader's timezone, including the date for older messages.
function localParts(iso: string, english: boolean) {
  const value = new Date(iso)
  if (!Number.isFinite(value.getTime())) return
  const two = (n: number) => String(n).padStart(2, '0')
  const today = new Date()
  const year = value.getFullYear()
  return {
    today: value.toDateString() === today.toDateString(), sameYear: year === today.getFullYear(),
    year: year + (english ? '-' : '年'),
    day: two(value.getMonth() + 1) + (english ? '-' : '月') + two(value.getDate()) + (english ? ' ' : '日 '),
    time: two(value.getHours()) + ':' + two(value.getMinutes()), seconds: ':' + two(value.getSeconds()),
  }
}

export function clockText(iso: string, seconds = false, english = false) {
  const p = localParts(iso, english)
  return p ? (p.today ? '' : (p.sameYear ? '' : p.year) + p.day) + p.time + (seconds ? p.seconds : '') : ''
}

export function fullTime(iso: string, english = false) {
  const p = localParts(iso, english)
  return p ? p.year + p.day + p.time + p.seconds : ''
}
