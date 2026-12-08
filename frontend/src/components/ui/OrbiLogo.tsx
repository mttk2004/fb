import React from 'react';
import { cn } from '@/lib/utils';

interface OrbiLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  showText?: boolean;
  label?: string;
}

export const OrbiLogo: React.FC<OrbiLogoProps> = ({
  size = 'md',
  className,
  showText = true,
  label = 'Orbi',
}) => {
  const iconSizes = {
    sm: 'w-8 h-8',
    md: 'w-9 h-9',
    lg: 'w-10 h-10',
  };

  const svgSizes = {
    sm: 'w-4 h-4',
    md: 'w-4.5 h-4.5',
    lg: 'w-5 h-5',
  };

  const textSizes = {
    sm: 'text-[17px]',
    md: 'text-[19px]',
    lg: 'text-[22px]',
  };

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <div
        className={cn(
          'rounded-full bg-orbi-primary text-white flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-[1.03]',
          iconSizes[size]
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={svgSizes[size]}
          aria-hidden="true"
        >
          <circle cx="9.25" cy="12" r="4.5" stroke="currentColor" strokeWidth="2.1" />
          <circle cx="14.75" cy="12" r="4.5" stroke="currentColor" strokeWidth="2.1" />
        </svg>
      </div>
      {showText && (
        <span
          className={cn(
            'font-display font-semibold tracking-tight text-orbi-ink dark:text-[#F5F1EB] leading-none',
            textSizes[size]
          )}
        >
          {label}
        </span>
      )}
    </div>
  );
};
