import type { SelectHTMLAttributes } from 'react';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

/** A native select with the shared rounded field style and chevron. */
export function Select({ className, ...props }: SelectProps) {
  return <select {...props} className={['shared-select', className].filter(Boolean).join(' ')} />;
}
