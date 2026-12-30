'use client'

// A large look at one artwork and everything the game knows about it. It floats above the Path
// bar while the target or the artwork you are on is hovered there, and costs no click.
import { X } from 'lucide-react'
import type { GameCard } from '@/lib/game-api'

// The museum's data separates several values with "|" and sometimes puts markup in titles.
const clean = (value: string) => value.replace(/<[^>]*>/g, '').replace(/\s*\|\s*/g, ', ')

export default function ArtworkPreview({ card, tag, tagColor }: { card: GameCard; tag: string; tagColor: string }) {
  const title = clean(card.title ?? 'Untitled')
  const details = [
    ['Artist', card.artist],
    ['Date', card.date],
    ['Medium', card.medium],
    ['Culture', card.culture],
    ['Classification', card.classification],
    ['Department', card.department],
  ].flatMap(([name, value]) => (name && value?.trim() ? [{ name, value: clean(value) }] : []))

  return (
    // The pointer passes through, so it can never trap the mouse or block a tile. The short delay
    // keeps it from flashing when the mouse only crosses the bar.
    <div
      role="tooltip"
      className="artwork-preview pointer-events-none fixed left-1/2 flex w-[min(960px,calc(100vw-24px))] -translate-x-1/2 flex-col overflow-hidden rounded-[22px] bg-white text-[#3c3931] shadow-[0_24px_60px_-16px_rgb(15_21_36/0.5),0_4px_12px_-2px_rgb(0_0_0/0.12)] md:flex-row"
      style={{ bottom: 'calc(var(--timeline-path-bottom, 18px) + 68px)', height: 'min(640px, calc(100dvh - var(--timeline-path-bottom, 18px) - 80px))' }}
    >
      <style>{`
        @keyframes artwork-preview-in { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
        .artwork-preview { animation: artwork-preview-in 160ms ease-out 120ms both }
        @media (prefers-reduced-motion: reduce) { .artwork-preview { animation: none } }
      `}</style>
      {/* Touch only. The tap bubbles to the layer behind the card, which closes the preview. */}
      <button type="button" aria-label="Close"
        className="pointer-events-auto absolute right-5 top-5 z-10 hidden h-11 w-11 items-center justify-center rounded-full bg-white/90 text-[#3c3931] shadow-md group-data-touch:flex">
        <X size={22} />
      </button>
      <div className="relative m-3 min-h-0 min-w-0 flex-1 overflow-hidden rounded-[14px] bg-[#e1ddd3]">
        {/* The small image is already loaded, so it shows while the full one arrives. */}
        {card.img && <img src={card.img} alt="" className="absolute inset-0 h-full w-full object-contain p-2" />}
        {card.full && <img src={card.full} alt={title} className="absolute inset-0 h-full w-full object-contain p-2" />}
      </div>
      <div className="flex-none overflow-hidden px-5 pb-5 pt-1 md:w-[310px] md:py-7 md:pl-4 md:pr-7">
        <span className="inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em]" style={{ background: tagColor }}>{tag}</span>
        <p className="mt-3 line-clamp-3 font-serif text-2xl font-bold leading-tight md:text-[28px]">{title}</p>
        {card.highlight && <p className="mt-2 text-[13px] font-medium text-[#a06d16]">A highlight of The Met&apos;s collection</p>}
        <dl className="mt-3 space-y-1.5 md:mt-5 md:space-y-3">
          {details.map(({ name, value }) => (
            <div key={name} className="flex gap-2 md:block">
              <dt className="w-[86px] flex-none text-xs leading-5 text-[#6f6b62] md:w-auto md:leading-4">{name}</dt>
              <dd className="line-clamp-2 text-sm leading-5 md:line-clamp-3 md:text-[15px]">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
