import type { Metadata } from 'next'
import GameBoard from '@/components/game/GameBoard'

const title = 'Daily puzzle - Open Metropolitan'
const description = "Click from artwork to artwork until you reach today's target. How few clicks do you need?"

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: '/daily' },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'Open Metropolitan',
    url: '/daily',
    title,
    description,
    images: [{ url: '/og-daily.jpg', width: 1200, height: 630, alt: 'Four artworks joined by a dotted trail that ends at the target' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og-daily.jpg'] },
}

export default function DailyPage() {
  return (
    <main className="min-h-screen bg-neutral-900">
      <GameBoard />
    </main>
  )
}
