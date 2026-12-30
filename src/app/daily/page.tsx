import type { Metadata } from 'next'
import GameBoard from '@/components/game/GameBoard'

export const metadata: Metadata = {
  title: 'Daily puzzle - Open Metropolitan',
  description: 'Click your way between two artworks through visual similarity, in as few clicks as you can.',
}

export default function DailyPage() {
  return (
    <main className="min-h-screen bg-neutral-900">
      <GameBoard />
    </main>
  )
}
