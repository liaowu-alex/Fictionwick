import type { ComponentPropsWithRef } from 'react'
import { CheckboxGlyph } from './components/base/checkbox/checkbox-glyph'
import { Button as BoardButton, type ButtonProps } from './components/base/buttons/button'
import { inputElementClassName } from './components/base/input/input'
import { textareaElementClassName } from './components/base/textarea/textarea'
import { cx } from './utils/cx'

export { Dialog, Disclosure, Summary, StatusChip } from './surfaces'
export { Counter } from './components/base/badges/counter'
export { Chip } from './components/base/badges/chip'
export { StatusDot } from './components/base/badges/status-dot'
export { ComposerLoader } from './components/application/composer-loader/composer-loader'
export { Input as TextField } from './components/base/input/input'
export { Textarea as TextAreaField } from './components/base/textarea/textarea'

// Preserve form submit defaults and the structure of compound menu and book rows.
export function Button({ className, variant, ...props }: ButtonProps) {
  const tone = variant ?? (className?.split(/\s+/).find(t => t === 'primary' || t === 'danger' || t === 'secondary') ?? 'ghost')
  return <BoardButton unwrapped variant={tone} data-board-button={tone} className={className} {...props} />
}

// The manuscript mirror, IME composition and account forms rely on native
// selection, names and exact refs. BoardUI exposes field element tokens for this.
export function Input({ className, type, ...props }: ComponentPropsWithRef<'input'>) {
  if (type === 'checkbox' && typeof props.checked === 'boolean') {
    return <span className="boardCheck">
      <input data-board-field="checkbox" type="checkbox" className={className} {...props} />
      <CheckboxGlyph size={className === 'queueInclude' ? 'sm' : 'md'} state={{
        isSelected: props.checked, isIndeterminate: false, isDisabled: !!props.disabled,
        isHovered: false, isFocusVisible: false,
      }} />
    </span>
  }
  const text = !type || ['text', 'search', 'password', 'email', 'number', 'url', 'tel'].includes(type)
  return <input data-board-field={text ? 'input' : type} type={type}
    className={text ? cx(inputElementClassName, 'flex-initial', className) : className} {...props} />
}

export function Textarea({ className, ...props }: ComponentPropsWithRef<'textarea'>) {
  return <textarea data-board-field="textarea" className={cx(textareaElementClassName, className)} {...props} />
}

// Preserve native option navigation, form value and the platform picker on phones.
export function Select({ className, ...props }: ComponentPropsWithRef<'select'>) {
  return <select data-board-field="select" className={cx(inputElementClassName, 'flex-initial', className)} {...props} />
}
export { ProgressBar } from './components/base/progress/progress'
export { NumberPin } from './NumberPin'
