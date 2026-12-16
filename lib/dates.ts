import type { AmazonLink } from '@/lib/amazon'

export type BookReleaseInfo = {
  releaseDate?: string
  isIncoming?: boolean
  pinned?: boolean
}

const RELEASE_TIMEZONE = 'Asia/Tokyo'

/** Calendar date for "today" in Japan — release schedules follow JST, not UTC. */
export function todayIsoDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: RELEASE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const y = parts.find((p) => p.type === 'year')!.value
  const m = parts.find((p) => p.type === 'month')!.value
  const d = parts.find((p) => p.type === 'day')!.value
  return `${y}-${m}-${d}`
}

export function formatReleaseDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

/** Release date is strictly after today in JST. */
export function isComingSoon(releaseDate: string): boolean {
  return releaseDate > todayIsoDate()
}

/** Pre-release title: explicit CMS flag or future release date (JST). */
export function isIncoming(book: BookReleaseInfo): boolean {
  if (book.isIncoming === true) return true
  if (book.releaseDate) return isComingSoon(book.releaseDate)
  return false
}

/** Amazon buy buttons: hidden while Incoming Publication is ON; otherwise allowed on/after release day (JST). */
export function shouldShowAmazon(
  book: BookReleaseInfo & { amazonUrl?: string; amazonLinks?: AmazonLink[] },
): boolean {
  if (book.isIncoming === true) return false
  const hasLinks =
    Boolean(book.amazonUrl) || Boolean(book.amazonLinks && book.amazonLinks.length > 0)
  if (!hasLinks) return false
  if (book.releaseDate && book.releaseDate > todayIsoDate()) return false
  return true
}

/** Prefer on-sale titles for the hero; pinned always wins. */
export function pickFeaturedBook<T extends BookReleaseInfo>(catalog: T[]): T | null {
  if (catalog.length === 0) return null
  const pinned = catalog.find((b) => b.pinned)
  if (pinned) return pinned
  const onSale = catalog.find((b) => !isIncoming(b))
  return onSale ?? catalog[0]
}
