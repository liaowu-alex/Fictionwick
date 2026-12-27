import { getPreferences, usePreferences } from '../Profile/preferences'
import { Button } from '../../boardui'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import signature from '../../assets/signature.svg'
import { createDropSound } from './dropSound'
import { fly, type FlightScene } from './swallowFlight'
import './signature.css'

// Registration points of the approved lockup. All moving pieces sample the
// same artwork. Use the original bitmap's 1254-unit space for wing hinges.
const scale = 312.8 / 1254
const bird = `translate(-19.527 3) scale(${scale})`
const inverse = `scale(${1/scale}) translate(19.527 -3)`
const letters = 'translate(297.537 157.622) scale(.7693)'
const dots = [89, 231, 509]
const drop = 'M0 3.8C-2.1 6 -7.1 8.1 -7.1 13.2C-7.1 17.4 -4 20.4 0 20.4C4 20.4 7.1 17.4 7.1 13.2C7.1 8.1 2.1 6 0 3.8Z'
const trail = 'M957 555C897 619 1097 647 1080 804C1054 1021 643 1207 412 1193C154 1178 211 1054 356 977C516 891 636 867 731 906C783 927 764 977 715 1006'

export function useSwallowFlight(scene: FlightScene, clearDrops?: (value: false) => void) {
  const id = useId()
  const root = useRef<SVGSVGElement>(null)
  const [flight, setFlight] = useState<'loading' | 'arrival' | 'wing' | 'still'>('loading')
  const { prefs } = usePreferences()
  const [systemReduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reduced = systemReduced || prefs.motion !== 'full'
  const moving = !reduced && flight !== 'still'
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)')
    function update() {
      reduce(preference.matches)
      setFlight('still')
      clearDrops?.(false)
    }
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [clearDrops])

  useLayoutEffect(() => {
    if (!moving || flight === 'loading') return
    return fly(root.current!, flight === 'arrival' ? scene : 'hover', () => setFlight('still'))
  }, [flight, moving, scene])

  return {
    root, id, reduced, moving, flight: moving ? flight : 'still',
    loaded: () => setFlight(old => old === 'loading' ? 'arrival' : old),
    playback: {
      onPointerEnter(event: React.PointerEvent<HTMLButtonElement>) {
        if (event.pointerType === 'mouse' && !moving && !reduced) setFlight('wing')
      },
      onClick: () => setFlight('arrival'),
    },
  }
}

export function HomeSignature({ english = false }: {english?: boolean}) {
  const [sound] = useState(createDropSound)
  const [dripping, drip] = useState(false)
  const { id, root, flight, moving, reduced, loaded, playback } = useSwallowFlight('home', drip)
  const art = '#' + id
  useEffect(() => sound.dispose, [sound])

  function rain() {
    if (dripping) return
    if (!reduced) drip(true)
    if (getPreferences().sound) sound.play(reduced ? 0 : .45)
  }

  return <div className="fwSignature" data-flight={flight}>
    <svg ref={root} viewBox="0 0 830.969 318.8" aria-hidden="true" fill="#143c36">
      <defs>
        <image id={id} width="830.969" height="318.8" href={signature} onLoad={loaded} />
        <clipPath id={id+'-bird'}><rect width="280" height="318.8" /></clipPath>
        <clipPath id={id+'-type'}>
          <path transform={letters} clipRule="evenodd"
            d={'M-1 -2H686V104H-1Z' + (dripping ? dots.map(x => `M${x-10} 0h20v25h-20Z`).join('') : '')} />
        </clipPath>
      </defs>
      {moving ? <Swallow id={id} /> : <use href={art} clipPath={`url(${art}-bird)`} />}
      <use href={art} clipPath={`url(${art}-type)`} />
      {dripping && <g transform={letters}>
        {dots.map((x, i) => <g key={x} transform={`translate(${x} 0)`} className="fwLetterDrop"
          onAnimationEnd={e => {
            if (i === dots.length - 1 && e.animationName === 'fwDot') drip(false)
          }}>
          <path d={drop} />
          <ellipse cy="151" rx="28" ry="5" stroke="#317d70" strokeWidth="3.5" fill="none" />
        </g>)}
      </g>}
    </svg>
    <Button className="fwFly" type="button" aria-label={english ? 'Replay the swallow’s flight' : '重播燕子入场'} disabled={reduced} {...playback} />
    <Button className="fwRain" type="button" aria-label={english ? 'Fictionwick, play a water drop' : 'Fictionwick，播放水滴声'} onClick={rain} />
  </div>
}

export function Swallow({ id }: { id: string }) {
  const paint = '#' + id + '-paint'
  return <g className="fwArrival">
    <defs>
      <g id={id+'-paint'}><use href={'#'+id} transform={inverse} /></g>
      <clipPath id={id+'-back'}><path d="M75 397L460 542Q552 585 600 617L618 686L506 718L185 726Z" /></clipPath>
      <clipPath id={id+'-body'}><path d="M510 705Q560 662 564 612L659 533L713 553L835 439L1020 542L992 556L954 565L934 576L895 653L774 831L520 835L339 874L160 1017L72 850L398 747Z" /></clipPath>
      <clipPath id={id+'-wing'}><path d="M141 0H722V574Q675 665 564 685C616 580 452 588 333 498L159 403Z" /></clipPath>
      <clipPath id={id+'-stream'}><path d="M954 565L991 556L1230 591L1225 1254H94V1053L407 855H832L932 684L922 584Z" /></clipPath>
      <mask id={id+'-road'} maskUnits="userSpaceOnUse" x="0" y="0" width="1254" height="1254">
        {[18, 46, 82, 120, 158].map((width, i) =>
          <path key={width} className="fwInk" d={trail} stroke="white" strokeLinecap="round"
            strokeWidth={width} strokeOpacity={.32 + .17*i} fill="none" />)}
      </mask>
    </defs>
    <g transform={bird}>
      <g clipPath={`url(#${id}-stream)`}><use href={paint} mask={`url(#${id}-road)`} /></g>
      <g className="fwPlumage">
        <g className="fwBackWing"><use href={paint} clipPath={`url(#${id}-back)`} /></g>
        <use href={paint} clipPath={`url(#${id}-body)`} />
        <g className="fwNearWing"><use href={paint} clipPath={`url(#${id}-wing)`} /></g>
      </g>
    </g>
  </g>
}
