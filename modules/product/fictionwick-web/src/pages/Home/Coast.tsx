import { usePreferences } from '../Profile/preferences'
import { useLayoutEffect, useRef, useState } from 'react'
import clear from '../../assets/coast-clear.jpg'
import clearTall from '../../assets/coast-clear-tall.jpg'
import monet from '../../assets/coast-monet.jpg'
import monetTall from '../../assets/coast-monet-tall.jpg'
import night from '../../assets/coast-night.jpg'
import nightTall from '../../assets/coast-night-tall.jpg'
import clearPreview from '../../assets/screen/coast-clear-preview.jpg'
import clearTallPreview from '../../assets/screen/coast-clear-tall-preview.jpg'
import monetPreview from '../../assets/screen/coast-monet-preview.jpg'
import monetTallPreview from '../../assets/screen/coast-monet-tall-preview.jpg'
import nightPreview from '../../assets/screen/coast-night-preview.jpg'
import nightTallPreview from '../../assets/screen/coast-night-tall-preview.jpg'
import { animateCoast } from './coastMotion'
import type { Mood } from './scenePicker'

const scenes = { clear: [clear,clearTall], monet: [monet,monetTall], night: [night,nightTall] }
const previews = {
  clear: [clearPreview, clearTallPreview], monet: [monetPreview, monetTallPreview], night: [nightPreview, nightTallPreview],
}
const portrait = '(max-aspect-ratio: 1/1)'

type Scene = { english: boolean; mood: Mood }
function Painting({ mood, english, incoming, settle }: Scene & { incoming: boolean; settle?: () => void }) {
  const { prefs: { motion } } = usePreferences()
  const painting = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loaded, setLoaded] = useState(false)
  // The global reduced-motion style disables animations completely, so no
  // animationend event is sent, including when that preference changes mid-fade.
  useLayoutEffect(() => {
    if (!incoming || !loaded) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const finish = () => { if (motion !== 'full' || reduced.matches) settle?.() }
    finish()
    reduced.addEventListener('change', finish)
    return () => reduced.removeEventListener('change', finish)
  }, [incoming, loaded, settle, motion])
  useLayoutEffect(() => {
    const target = canvas.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const image = painting.current!
    let stop: (() => void) | undefined
    function update() {
      if (!image.complete || !image.naturalWidth) return
      setLoaded(true)
      stop?.()
      stop = animateCoast(target, image, image.naturalHeight > image.naturalWidth, mood, motion !== 'full' || reduced.matches)
    }
    update()
    reduced.addEventListener('change', update)
    // Re-sample the grass when <picture> finishes switching portrait sources.
    image.addEventListener('load', update)
    return () => {
      stop?.()
      reduced.removeEventListener('change', update)
      image.removeEventListener('load', update)
    }
  }, [mood, motion])

  const [wide,tall] = scenes[mood]
  const [preview, previewTall] = previews[mood]
  const caption = mood === 'night'
    ? (english ? 'Moonlight and a lighthouse shining across the bay' : '月光落在海面，海岬上的灯塔亮起')
    : (english ? 'A lighthouse across the bay, with a leafy tree and wildflowers in the sea breeze' : '海岬上的灯塔，树叶和野花迎着海风')
  return <>
    <picture className={incoming ? (loaded ? 'fwNewSky' : 'fwNextSky') : undefined}
      aria-hidden={!settle} onAnimationEnd={settle}>
      <source media={portrait} srcSet={tall} />
      <img ref={painting} src={wide} fetchPriority="high" draggable={false} alt={caption}
        style={{ opacity: loaded ? 1 : 0 }} />
      <canvas ref={canvas} aria-hidden="true" />
    </picture>
    {!loaded && !incoming && <picture className="fwPreview" aria-hidden="true">
      <source media={portrait} srcSet={previewTall} />
      <img src={preview} fetchPriority="high" alt="" />
    </picture>}
  </>
}

export function Coast({ english, mood }: Scene) {
  // Only load the requested painting. Keep the old one until the next has
  // decoded and faded in. Switching back mid-fade reuses the original canvas.
  const [previous, setPrevious] = useState(mood)
  return <div className="fwScene">
    <Painting key={mood} english={english} mood={mood} incoming={previous !== mood} settle={() => setPrevious(mood)} />
    {mood !== previous && <Painting key={previous} english={english} mood={previous} incoming={false} />}
  </div>
}
