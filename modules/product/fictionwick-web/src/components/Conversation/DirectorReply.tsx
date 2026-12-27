import { reduceMotion } from '../../pages/Profile/preferences'
import { useLanguage } from '../../i18n'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { RiArrowRightUpLine } from '@remixicon/react'
import { Button } from '../../boardui'

// The API delivers a complete reply. Reveal it in place without changing the
// stored text, the text available to assistive technology, or scroll height.
function reveal(paragraph: HTMLParagraphElement, text: string) {
  const node = paragraph.firstChild
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduceMotion() || reduced.matches || document.hidden || !paragraph.getClientRects().length ||
    !CSS.highlights || !Intl.Segmenter || !(node instanceof Text) || text.length < 4) return

  const ends = Array.from(new Intl.Segmenter().segment(text), s => s.index + s.segment.length)
  const duration = Math.min(1800, ends.length * 22)
  const tail = new Range()
  tail.setStart(node, ends[0])
  tail.setEnd(node, text.length)
  const hidden = new Highlight(tail)
  CSS.highlights.set('fw-reply-tail', hidden)
  paragraph.dataset.revealing = 'true'
  const start = performance.now()
  const tick = (time: number) => {
    const position = Math.floor(Math.max(0, time - start) / duration * ends.length)
    if (position >= ends.length - 1) return finish()
    tail.setStart(node, ends[position])
    frame = requestAnimationFrame(tick)
  }
  let frame = requestAnimationFrame(tick)
  function finish() {
    cancelAnimationFrame(frame)
    if (CSS.highlights.get('fw-reply-tail') === hidden) CSS.highlights.delete('fw-reply-tail')
    delete paragraph.dataset.revealing
    paragraph.removeEventListener('pointerdown', finish)
    document.removeEventListener('visibilitychange', finish)
    reduced.removeEventListener('change', finish)
  }
  paragraph.addEventListener('pointerdown', finish)
  document.addEventListener('visibilitychange', finish)
  reduced.addEventListener('change', finish)
  return finish
}

export function DirectorReply({ id, text, at, latest, guest, pick, children }: {
  id?: string; text: string; at?: string; latest?: boolean; guest?: boolean; pick?: (s: string) => void
  children?: ReactNode
}) {
  const { t } = useLanguage()
  const reply = useRef<HTMLParagraphElement>(null)
  useLayoutEffect(() => {
    // Reading older turns, restoring a tab or opening previous work should be instant.
    if (!latest || !reply.current || !at || !(Date.parse(at) >= Math.max(performance.timeOrigin, Date.now() - 10000))) return
    return reveal(reply.current, text)
  }, [at, latest, text])

  // Only explicit alternatives in the original prose get shortcuts. They
  // prepare editable responses without sending or changing the manuscript.
  const [question, ...paths] = text.split(/(?<=[。？])(?=如果是)/u)
  const choices = paths.map(line => /^如果是([^，。？！\n]{1,16})，[^。？！\n]+。$/u.exec(line)?.[1])
  const offer = pick && question.endsWith('？') && choices.length >= 2 && choices.length <= 3 && choices.every(Boolean)
  return <>
    <p ref={reply} className={guest ? 'reply guestReply' : 'reply'} id={id}>{text}</p>
    {children}
    {offer && <div className="directions replyDirections" role="group" aria-label={t('选择方向填入对话框', 'Choose a direction to add to your draft')}>
      {choices.map((title, i) => <Button key={i} title={t('填入回复 · ', 'Use reply · ') + title}
        onClick={() => pick('I’d like to explore “' + title + '”.')}>
        {title}<RiArrowRightUpLine aria-hidden />
      </Button>)}
    </div>}
  </>
}
