import React from 'react';
import { Slot } from '@radix-ui/react-slot';

const variantClass = {
  default: 'button primary',
  outline: 'button secondary',
  secondary: 'button secondary',
  destructive: 'button reject',
  positive: 'button confirm',
  ghost: 'button ghost',
};

/** shadcn/ui's button composition with CivicFix theme classes. */
export function Button({ asChild = false, variant = 'default', className = '', type = 'button', ...props }) {
  const Component = asChild ? Slot : 'button';
  return <Component data-slot="button" type={asChild ? undefined : type} className={`${variantClass[variant] || variantClass.default} ${className}`.trim()} {...props} />;
}
