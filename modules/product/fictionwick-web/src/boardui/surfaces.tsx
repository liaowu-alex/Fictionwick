import type { ComponentPropsWithRef } from 'react'
import { Chip } from './components/base/badges/chip'
import { cx } from './utils/cx'

// Keep the browser's modal stack, cancel events and focus return, and the
// native find-in-page behaviour of details. The BoardUI surface tokens are
// applied to the existing nodes so scroll containers and refs stay intact.
export function Dialog({ className, ...props }: ComponentPropsWithRef<'dialog'>) {
  return <dialog data-board-surface="dialog"
    className={cx('rounded-3xl border-separator-border bg-background-full shadow-xs', className)} {...props} />
}

export function Disclosure({ className, ...props }: ComponentPropsWithRef<'details'>) {
  return <details data-board-surface="disclosure" className={cx('min-w-0', className)} {...props} />
}

export function Summary({ className, ...props }: ComponentPropsWithRef<'summary'>) {
  return <summary data-board-trigger="disclosure"
    className={cx('cursor-pointer rounded-lg text-text-primary focus-visible:ring-border-focus-ring', className)} {...props} />
}

export function StatusChip({ className, ...props }: ComponentPropsWithRef<'span'>) {
  return <Chip {...props} data-board-status="" color="soft" variant="caption" className={cx('pill', className)} />
}
