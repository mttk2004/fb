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
        'inline-flex items-center justify-center shrink-0 align-middle text-fb-primary transition-transform duration-200 hover:scale-115 select-none',
        className
      )}
      title={showTooltip ? 'Đã xác minh chính chủ (Meta Verified)' : undefined}
    >
      <BadgeCheck
        className={cn(
          sizeClasses[size],
          'fill-fb-primary text-white drop-shadow-[0_1px_2.5px_rgba(8,102,255,0.45)]'
        )}
      />
    </span>
  );
};
