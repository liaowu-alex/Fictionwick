import { useSearchParams } from 'react-router'
import { GuestWorkspace } from '../stores/GuestWorkspace'
import { Shell } from '../components/Shell/Shell'
import { ShelfPage } from '../pages/Shelf/ShelfPage'
import { WorkspacePage } from '../pages/Workspace/WorkspacePage'
import '../components/Shell/deskScene.css'
import '../components/Shell/nightDesk.css'
import '../components/Shell/nightPages.css'

export default function Studio() {
  const [params] = useSearchParams()
  const ideas = params.get('view') === 'shelf' && params.get('part') === 'ideas'
  return <GuestWorkspace>
    <Shell shelf={ideas}>{ideas ? <ShelfPage /> : <WorkspacePage />}</Shell>
  </GuestWorkspace>
}
