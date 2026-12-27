const angles = { down: 0, up: 180, left: 90, right: -90 }

// Keep the outer SVG free for the trigger's own open/close rotation.
export function Chevron({ direction = 'down' }: { direction?: keyof typeof angles }) {
  return <svg aria-hidden="true" data-board-icon="chevron" width="24" height="24" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path transform={`rotate(${angles[direction]} 12 12)`} d="M6 9.5 10.8 14.3Q12 15.5 13.2 14.3L18 9.5" />
  </svg>
}
