import React from 'react';
import { cn } from '@/lib/utils';

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => {
  return (
    <div
      className={cn(
        'animate-pulse rounded-lg bg-orbi-oat dark:bg-orbi-oat-dark',
        className
      )}
    />
  );
};
