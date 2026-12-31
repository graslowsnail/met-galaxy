'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

// None of these is ever a daily target, so the example gives nothing away.
const EXAMPLE = [
  { image: 'sphinx', alt: 'Ivory sphinx', caption: 'Pick any artwork', place: 'left-[6.5%] top-[2.5%] sm:left-[4%] sm:top-[13%]' },
  { image: 'procession', alt: 'Print of a Roman procession', caption: 'Get closer', place: 'left-[56.5%] top-[10.5%] sm:left-[28%] sm:top-[25%]' },
  { image: 'pantheon', alt: 'Print of the Pantheon in Rome', caption: 'Keep going', place: 'left-[6.5%] top-[52%] sm:left-[52%] sm:top-[13%]' },
  { image: 'arch', alt: 'Print of a Roman triumphal arch', caption: 'Reach the target', place: 'left-[56.5%] top-[60.5%] sm:left-[76%] sm:top-[25%]' },
]
const TRAIL = { fill: 'none', stroke: '#a3322a', strokeWidth: 4, strokeDasharray: '10 9', strokeLinecap: 'round' } as const

export default function HowToPlay({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const play = useRef<HTMLButtonElement>(null)
  useEffect(() => { dialog.current?.showModal(); play.current?.focus() }, [])
  const close = () => dialog.current?.close()

  // Focusable, so keys stay inside: the game board treats Backspace as "go back one artwork".
  return (
    <dialog ref={dialog} tabIndex={-1} onClose={onClose} onKeyDown={(e) => e.stopPropagation()} aria-labelledby="how-to-play-title"
      onClick={(e) => { if (e.target === e.currentTarget) close() }}
      className="m-auto max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[380px] overflow-y-auto overscroll-contain rounded-[24px] bg-[#fdfcfa] text-[#3c3931] shadow-[0_24px_60px_-16px_rgb(15_21_36/0.5)] outline-none backdrop:bg-[#28251f]/65 sm:max-w-[680px]">
      <div className="relative p-[18px] pb-0 sm:p-7 sm:pb-0">
        <button type="button" aria-label="Close" onClick={close}
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#efece4] text-[#3c3931] hover:bg-[#e1ddd3]">
          <X size={20} />
        </button>
        <h2 id="how-to-play-title" className="px-1 pr-12 font-serif text-[29px] font-bold leading-tight">How to play</h2>
        <p className="mt-2 px-1 pr-8 text-base leading-snug text-[#55514a]">Click from artwork to artwork until you reach the target.</p>

        <div className="relative mt-3.5 aspect-[311/378] rounded-[16px] border border-[#ddd6c2] bg-[#f3f0e4] sm:aspect-[624/236]">
          <svg viewBox="0 0 311 378" aria-hidden="true" className="absolute inset-0 h-full w-full sm:hidden">
            <path d="M78 66Q155 40 180 70M176 128Q156 178 138 236M136 272Q156 290 178 286" {...TRAIL} />
          </svg>
          <svg viewBox="0 0 624 236" aria-hidden="true" className="absolute inset-0 hidden h-full w-full sm:block">
            <path d="M156 78Q168 80 178 102M306 112Q318 104 328 82M456 78Q468 80 478 102" transform="translate(0 9)" {...TRAIL} />
          </svg>
          <ol>
            {EXAMPLE.map(({ image, alt, caption, place }, i) => {
              const last = i === EXAMPLE.length - 1
              return (
                <li key={image} className={`absolute w-[37%] sm:w-[20%] ${place}`}>
                  <img src={`/how-to-play/${image}.webp`} alt={alt} width={300} height={300}
                    className={`block aspect-square w-full rounded-[14px] border-4 object-cover shadow-md ${last ? 'border-[#e8a020]' : 'border-white'}`} />
                  <span aria-hidden="true" className={`absolute -right-2 -top-2 flex h-[26px] w-[26px] items-center justify-center rounded-full text-[13px] font-bold shadow ${last ? 'bg-[#e8a020]' : 'bg-white'}`}>{i + 1}</span>
                  <p className="-mx-4 mt-1.5 text-center text-[13px] font-medium leading-tight">{caption}</p>
                </li>
              )
            })}
          </ol>
        </div>
        <p className="mt-3.5 px-1 text-[14.5px] leading-snug text-[#55514a]">This example takes <b>4 clicks</b>. Fewer is better, and going back costs a click.</p>
      </div>
      <div className="sticky bottom-0 bg-[#fdfcfa] px-[18px] pb-[18px] pt-3.5 sm:px-7 sm:pb-7">
        <button ref={play} type="button" onClick={close}
          className="h-[50px] w-full rounded-full bg-[#3c3931] text-base font-semibold text-[#fdfcfa] hover:opacity-90">
          Play today&apos;s puzzle
        </button>
      </div>
    </dialog>
  )
}
