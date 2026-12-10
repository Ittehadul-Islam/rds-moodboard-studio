import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@renderer/lib/utils'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass/50 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-paper hover:bg-ink/85 shadow-sm',
        brass: 'bg-brass text-white hover:bg-brass-2 shadow-sm',
        outline: 'border border-line bg-card hover:bg-paper-2 text-ink',
        ghost: 'hover:bg-paper-2 text-ink-2 hover:text-ink',
        danger: 'bg-danger text-white hover:bg-danger/85',
        link: 'text-brass underline-offset-4 hover:underline px-0'
      },
      size: { sm: 'h-7 px-2.5 text-xs', md: 'h-9 px-3.5 text-[13px]', lg: 'h-11 px-5 text-sm', icon: 'h-8 w-8', iconSm: 'h-7 w-7 [&_svg]:size-3.5' }
    },
    defaultVariants: { variant: 'outline', size: 'md' }
  }
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, type = 'button', ...props }, ref) => (
  <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
))
Button.displayName = 'Button'
