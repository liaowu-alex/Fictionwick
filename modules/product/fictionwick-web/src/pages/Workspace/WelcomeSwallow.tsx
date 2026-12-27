import swallow from '../../assets/swallow.png'
import { Button } from '../../boardui'
import { useLanguage } from '../../i18n'
import { Swallow, useSwallowFlight } from '../Home/HomeSignature'
import './welcomeSwallow.css'

// The stand-alone PNG is the exact image embedded in the home signature.
// Keep its original registration so the same wing pivots and ink path fit.
const crop = { x: -19.527, y: 3, width: 312.8, height: 312.8 }
const viewBox = `${crop.x} ${crop.y} ${crop.width} ${crop.height}`

export function WelcomeSwallow() {
  const { t } = useLanguage()
  const { id, root, flight, moving, reduced, loaded, playback } = useSwallowFlight('studio')
  const label = t('重播燕子入场', 'Replay the swallow’s flight')
  // The original bitmap always reserves the responsive image box. Remove the
  // moving layers when settled so typing and scrolling need no animation work.
  // The PNG may already be cached by the rail. SVG <image> in <defs>
  // does not reliably dispatch a second load event in that case.
  const still = <img onLoad={reduced ? undefined : loaded} className="fwBird" alt="" src={swallow} width={1254} height={1254} />
  return <div className="paperbird" data-flight={flight}>
    {reduced ? still : <Button type="button" className="welcomeSwallow" data-click-feedback="none"
      aria-label={label} title={label} {...playback}>
      {still}
      {moving && <svg ref={root} viewBox={viewBox} aria-hidden="true">
        <defs><image id={id} {...crop} href={swallow} /></defs>
        <Swallow id={id} />
      </svg>}
    </Button>}
  </div>
}
