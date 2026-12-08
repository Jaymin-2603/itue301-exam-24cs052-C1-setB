export function getPayableFee(consultationFee, visitType) {
  const fee = Number(consultationFee)
  if (!Number.isFinite(fee) || fee < 0) return 0
  return Math.round(fee * (visitType === 'video' ? 0.8 : 1))
}

export function formatAppointmentDate(value) {
  if (!value) return '—'

  let year
  let month
  let day
  if (typeof value === 'string') {
    const isoDate = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
    if (isoDate) {
      const [, isoYear, isoMonth, isoDay] = isoDate
      year = isoYear
      month = isoMonth
      day = isoDay
    }
  }

  if (!year) {
    const parsedDate = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(parsedDate.getTime())) return '—'
    year = String(parsedDate.getFullYear())
    month = String(parsedDate.getMonth() + 1)
    day = String(parsedDate.getDate())
  }

  const checked = new Date(Number(year), Number(month) - 1, Number(day))
  if (
    checked.getFullYear() !== Number(year) ||
    checked.getMonth() !== Number(month) - 1 ||
    checked.getDate() !== Number(day)
  ) {
    return '—'
  }

  return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`
}
