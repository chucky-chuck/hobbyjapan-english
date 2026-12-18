import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { getAllBooks, getBook, getAdjacentBooks, getRelatedBooks } from '@/sanity/queries'
import { formatReleaseDate, isIncoming, shouldShowAmazon } from '@/lib/dates'
import { seriesColor, seriesPath } from '@/lib/series'
import { getSiteUrl, SITE_NAME } from '@/lib/site'
import { primaryAmazonUrl, resolveAmazonLinks } from '@/lib/amazon'
import { TrackOutboundLink } from '@/components/TrackOutboundLink'
import { AmazonBuyLinks } from '@/components/AmazonBuyLinks'
import { IncomingBadge } from '@/components/IncomingBadge'

export const revalidate = 60

export async function generateStaticParams() {
  const books = await getAllBooks()
  return books.map((b) => ({ slug: b.slug.current }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const book = await getBook(slug)
  if (!book) return {}

  const title = book.title
  const description = book.description?.substring(0, 160) ?? `${book.series} publication from Hobby Japan`
  const coverImages = book.cover?.asset?.url
    ? [{ url: book.cover.asset.url, alt: book.title }]
    : undefined

  return {
    title,
    description,
    alternates: { canonical: `/books/${slug}` },
    openGraph: {
      title,
      description,
      type: 'book',
      images: coverImages,
      url: `/books/${slug}`,
      siteName: SITE_NAME,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: coverImages?.map((i) => i.url),
    },
  }
}

export default async function BookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const book = await getBook(slug)
  if (!book) notFound()

  const { prev, next } = await getAdjacentBooks(book.releaseDate, book.order)
  const relatedBooks = await getRelatedBooks(book.series, slug)

  const amazonLinks = resolveAmazonLinks(book.amazonLinks, book.amazonUrl)
  const amazonUrl = primaryAmazonUrl(book.amazonLinks, book.amazonUrl)
  const incoming = isIncoming(book)
  const showAmazon = shouldShowAmazon(book)
  const siteUrl = getSiteUrl()
  const catalogUrl = `${siteUrl}/books/${slug}`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Book',
    name: book.title,
    ...(book.subtitle && { alternativeHeadline: book.subtitle }),
    ...(book.description && { description: book.description }),
    ...(book.cover?.asset?.url && { image: book.cover.asset.url }),
    ...(book.releaseDate && { datePublished: book.releaseDate }),
    url: catalogUrl,
    ...(amazonUrl && showAmazon && { sameAs: [amazonUrl] }),
    ...(showAmazon && amazonUrl && {
      offers: {
        '@type': 'Offer',
        url: amazonUrl,
        availability: incoming
          ? 'https://schema.org/PreOrder'
          : 'https://schema.org/InStock',
        ...(incoming && book.releaseDate && { availabilityStarts: book.releaseDate }),
      },
    }),
    ...(!showAmazon && incoming && book.releaseDate && {
      offers: {
        '@type': 'Offer',
        availability: 'https://schema.org/PreOrder',
        availabilityStarts: book.releaseDate,
      },
    }),
    author: { '@type': 'Organization', name: 'Hobby Japan' },
    publisher: { '@type': 'Organization', name: 'Hobby Japan' },
    bookFormat: 'https://schema.org/EBook',
    inLanguage: 'en',
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl },
      { '@type': 'ListItem', position: 2, name: book.series, item: `${siteUrl}${seriesPath(book.series)}` },
      { '@type': 'ListItem', position: 3, name: book.title, item: `${siteUrl}/books/${slug}` },
    ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {/* Breadcrumb */}
      <div style={{ maxWidth: 1100, margin: '20px auto 0', padding: '0 24px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
        <Link href="/" style={{ color: '#c8a84b' }}>Home</Link>
        <span style={{ margin: '0 8px' }}>›</span>
        <Link href={seriesPath(book.series)} style={{ color: '#c8a84b' }}>
          {book.series}
        </Link>
        <span style={{ margin: '0 8px' }}>›</span>
        <span style={{ color: '#e8e8e8' }}>{book.title.substring(0, 50)}{book.title.length > 50 ? '…' : ''}</span>
      </div>

      {/* Detail layout */}
      <div className="detail-grid" style={{
        maxWidth: 1100, margin: '32px auto 60px', padding: '0 24px',
        display: 'grid', gridTemplateColumns: '260px 1fr', gap: 48, alignItems: 'start',
      }}>
        {/* Cover + CTAs */}
        <div>
          {book.cover?.asset?.url ? (
            <Image
              src={book.cover.asset.url}
              alt={book.title}
              width={260}
              height={360}
              style={{ width: '100%', height: 'auto', borderRadius: 6, boxShadow: '0 8px 32px rgba(0,0,0,0.6)', display: 'block' }}
              priority
            />
          ) : (
            <div style={{ aspectRatio: '5/7', background: '#2e2e2e', borderRadius: 6 }} />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
            {showAmazon && amazonLinks.length > 0 && (
              <AmazonBuyLinks
                links={amazonLinks}
                slug={slug}
                series={book.series}
                location="detail"
              />
            )}
            {incoming && (
              <p className="incoming-detail-notice">
                {book.releaseDate ? (
                  <>Available <strong>{formatReleaseDate(book.releaseDate)}</strong></>
                ) : (
                  <>Coming soon — check back for the release date</>
                )}
              </p>
            )}
            {book.pdf?.asset?.url && (
              <TrackOutboundLink
                href={book.pdf.asset.url}
                target="_blank"
                rel="noopener noreferrer"
                event="PDF Download"
                eventData={{ slug, series: book.series }}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  background: 'transparent', color: '#c8a84b', fontWeight: 600, fontSize: '0.85rem',
                  padding: '10px 0', borderRadius: 4, border: '1px solid #c8a84b',
                }}
              >
                <svg viewBox="0 0 24 24" width={16} height={16} fill="currentColor">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 1.5L18.5 9H13V3.5zM12 17l-4-4h2.5v-4h3v4H16l-4 4z" />
                </svg>
                Free PDF Preview
              </TrackOutboundLink>
            )}
          </div>
        </div>

        {/* Info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <span style={{
            display: 'inline-block', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em',
            color: seriesColor(book.series), border: `1px solid ${seriesColor(book.series)}`,
            padding: '3px 10px', borderRadius: 2, alignSelf: 'flex-start',
          }}>
            {book.series}
          </span>

          {incoming ? (
            <div style={{ alignSelf: 'flex-start' }}>
              <IncomingBadge />
            </div>
          ) : book.isNew ? (
            <span style={{
              display: 'inline-block', background: '#c0392b', color: '#fff',
              fontSize: '0.7rem', fontWeight: 700, padding: '3px 10px',
              borderRadius: 2, letterSpacing: '0.1em', textTransform: 'uppercase', alignSelf: 'flex-start',
            }}>
              New Release
            </span>
          ) : null}

          <h1 style={{ fontSize: '1.8rem', fontWeight: 800, lineHeight: 1.25, color: '#fff' }}>
            {book.title}
          </h1>

          {book.subtitle && (
            <p style={{ fontSize: '1rem', color: '#e8c96b', fontStyle: 'italic' }}>
              {book.subtitle}
            </p>
          )}

          <hr style={{ border: 'none', borderTop: '1px solid #3a3a3a' }} />

          {(incoming || book.releaseDate) && (
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {incoming ? (
                book.releaseDate ? (
                  <>Coming soon: <strong style={{ color: 'var(--accent-light)' }}>{formatReleaseDate(book.releaseDate)}</strong></>
                ) : (
                  <>Release date <strong style={{ color: 'var(--accent-light)' }}>TBA</strong></>
                )
              ) : (
                <>On sale: <strong style={{ color: 'var(--accent)' }}>{formatReleaseDate(book.releaseDate!)}</strong></>
              )}
            </p>
          )}

          {book.description && (
            <>
              <p style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Description
              </p>
              <p style={{ fontSize: '0.95rem', color: 'var(--text)', lineHeight: 1.8 }}>
                {book.description}
              </p>
            </>
          )}

          {relatedBooks.length > 0 && (
            <div style={{ marginTop: 8 }}>
              <p style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 16 }}>
                More in {book.series}
              </p>
              <div className="related-books-grid">
                {relatedBooks.map((related) => (
                  <Link key={related._id} href={`/books/${related.slug.current}`} className="related-book-link">
                    <div className="related-book-card">
                      {related.cover?.asset?.url ? (
                        <div style={{ position: 'relative', aspectRatio: '5/7', overflow: 'hidden' }}>
                          <Image
                            src={related.cover.asset.url}
                            alt={related.title}
                            fill
                            style={{ objectFit: 'cover' }}
                            sizes="140px"
                          />
                        </div>
                      ) : (
                        <div style={{ aspectRatio: '5/7', background: 'var(--surface2)' }} />
                      )}
                      <p style={{
                        fontSize: '0.72rem', fontWeight: 700, color: 'var(--text)',
                        lineHeight: 1.35, padding: '8px 10px',
                        display: '-webkit-box', WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}>
                        {related.title}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Pagination */}
      <div style={{
        maxWidth: 1100, margin: '0 auto 60px', padding: '24px 24px 0',
        display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap',
        borderTop: '1px solid #3a3a3a',
      }}>
        {prev ? (
          <Link href={`/books/${prev.slug.current}`} style={{
            fontSize: '0.8rem', color: 'var(--accent)', border: '1px solid var(--border)',
            padding: '8px 16px', borderRadius: 3, maxWidth: '40%',
          }}>
            <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 2 }}>Newer release</span>
            ← {prev.title.substring(0, 40)}{prev.title.length > 40 ? '…' : ''}
          </Link>
        ) : (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', border: '1px solid var(--border)', padding: '8px 16px', borderRadius: 3 }}>← Newer release</span>
        )}
        <Link href="/" style={{ fontSize: '0.8rem', color: 'var(--text-muted)', border: '1px solid var(--border)', padding: '8px 16px', borderRadius: 3 }}>
          ↑ All Publications
        </Link>
        {next ? (
          <Link href={`/books/${next.slug.current}`} style={{
            fontSize: '0.8rem', color: 'var(--accent)', border: '1px solid var(--border)',
            padding: '8px 16px', borderRadius: 3, maxWidth: '40%', textAlign: 'right',
          }}>
            <span style={{ display: 'block', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 2 }}>Older release</span>
            {next.title.substring(0, 40)}{next.title.length > 40 ? '…' : ''} →
          </Link>
        ) : (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', border: '1px solid var(--border)', padding: '8px 16px', borderRadius: 3 }}>Older release →</span>
        )}
      </div>

      {/* Mobile responsive styles */}
      <style>{`
        @media (max-width: 700px) {
          .detail-grid { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </>
  )
}
