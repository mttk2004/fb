import React from 'react';
import { BadgeCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VerifiedBadgeProps {
  size?: 'sm' | 'md' | 'lg';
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
    sm: 'w-3.5 h-3.5',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  return (
    <span
      className={cn('inline-flex items-center justify-center shrink-0 align-middle text-fb-primary', className)}
      title={showTooltip ? 'Đã xác minh chính chủ (Meta Verified)' : undefined}
    >
      <BadgeCheck className={cn(sizeClasses[size], 'fill-fb-primary text-white')} />
    </span>
  );
};
