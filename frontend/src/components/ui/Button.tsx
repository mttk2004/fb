import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      loadingText,
      disabled,
      children,
      leftIcon,
      rightIcon,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center font-semibold transition-all duration-150 rounded-full cursor-pointer select-none focus:outline-hidden disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none active:scale-[0.98] disabled:active:scale-100';

    const variants = {
      primary: 'bg-orbi-primary text-white hover:bg-orbi-primary-hover shadow-xs',
      secondary:
        'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover border border-divider-light/80 dark:border-divider-dark',
      danger: 'bg-[#93000A] text-white hover:bg-[#7A0008] shadow-xs',
      outline:
        'border border-divider-light dark:border-divider-dark bg-surface-light dark:bg-surface-dark text-orbi-ink dark:text-[#F5F1EB] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark',
      ghost:
        'bg-transparent text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark',
    };

    const sizes = {
      sm: 'text-xs px-3.5 py-1.5 gap-1.5',
      md: 'text-xs px-4 py-2 gap-2',
      lg: 'text-sm px-5 py-2.5 gap-2',
      icon: 'p-2 rounded-full',
    };

    const isButtonDisabled = Boolean(disabled || isLoading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isButtonDisabled}
        aria-busy={isLoading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{loadingText || children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
