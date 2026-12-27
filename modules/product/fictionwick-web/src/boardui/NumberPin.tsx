import { Counter } from './components/base/badges/counter'
import './numberPin.css'

/** Map pin shared by the editable sheet, conversation and review. */
export function NumberPin({ children, className = '', generated = false }: {
  children: number | string; className?: string; generated?: boolean
}) {
  return <span className={'numberPin ' + className} data-digits={String(children).length}>
    <svg aria-hidden="true" viewBox="0 0 18 22" focusable="false">
      <path d="M9 22C7.8 20.1 6.5 18.3 4.4 16.5A9 9 0 1 1 13.6 16.5C11.5 18.3 10.2 20.1 9 22Z" />
    </svg>
    <Counter className="pinValue" data-number={generated ? children : undefined}>{generated ? null : children}</Counter>
  </span>
}
