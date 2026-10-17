const variantClass = {
  default: 'button primary',
  outline: 'button secondary',
  secondary: 'button secondary',
  destructive: 'button reject',
  positive: 'button confirm',
  ghost: 'button ghost',
};

/** RoadSense's CSS-backed Button uses the small variant API familiar from shadcn/ui. */
export function Button({ variant = 'default', className = '', type = 'button', ...props }) {
  return <button data-slot="button" type={type} className={`${variantClass[variant] || variantClass.default} ${className}`.trim()} {...props} />;
}
