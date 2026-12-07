import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  showTooltip?: boolean;
  isVerified?: boolean;
}

export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  size = 'md',
  className,
  showTooltip = true,
  isVerified = true,
}) => {
  if (!isVerified) return null;
  const sizeClasses = {
    xs: 'w-3 h-3',
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
    xl: 'w-6 h-6',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 align-middle text-[#3C6753] dark:text-[#5BA07F] transition-transform duration-200 hover:scale-110 select-none',
        className
      )}
      title={showTooltip ? 'Tài khoản đã xác minh (Verified)' : undefined}
    >
      <BadgeCheck
        className={cn(
          sizeClasses[size],
          'fill-[#3C6753] dark:fill-[#5BA07F] text-white dark:text-[#171412]'
        )}
      />
    </span>
  );
};
