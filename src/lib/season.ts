/** Saison läuft Juli–Juni, z.B. "2026/27". */
export function seasonOf(iso: string): string {
  const d = new Date(iso)
  const start = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1
  return `${start}/${String((start + 1) % 100).padStart(2, '0')}`
}
