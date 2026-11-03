import React, { useState, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  isOnline?: boolean;
  isVerified?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  className,
  isOnline,
  isVerified = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const sizeClasses = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-20 h-20 text-xl',
    '2xl': 'w-32 h-32 text-3xl',
  };

  const verifiedRingClasses = {
    xs: 'ring-[1.5px] ring-fb-primary ring-offset-1 ring-offset-surface-light dark:ring-offset-surface-dark',
    sm: 'ring-2 ring-fb-primary ring-offset-1 ring-offset-surface-light dark:ring-offset-surface-dark',
    md: 'ring-2 ring-fb-primary ring-offset-1.5 ring-offset-surface-light dark:ring-offset-surface-dark',
    lg: 'ring-[2.5px] ring-fb-primary ring-offset-2 ring-offset-surface-light dark:ring-offset-surface-dark',
    xl: 'ring-[3px] ring-fb-primary ring-offset-2 ring-offset-surface-light dark:ring-offset-surface-dark shadow-md',
    '2xl': 'ring-4 ring-fb-primary ring-offset-4 ring-offset-surface-light dark:ring-offset-surface-dark shadow-xl',
  };

  const showFallback = !src || hasError || (typeof src === 'string' && src.trim() === '');

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 rounded-full select-none transition-all duration-200',
        sizeClasses[size],
        isVerified && verifiedRingClasses[size],
        className
      )}
    >
      {showFallback ? (
        /* Unified Default Facebook Avatar (Circular gray background + white/soft gray silhouette) */
        <div
          className="w-full h-full rounded-full overflow-hidden bg-[#D8DADF] dark:bg-[#3A3B3C] flex items-center justify-center ring-1 ring-black/5 dark:ring-white/10"
          title={name || 'Người dùng Facebook'}
        >
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Facebook silhouette: Head + Curved shoulders */}
            <circle cx="50" cy="38" r="18" className="fill-white dark:fill-[#B0B3B8]" />
            <path
              d="M 16,100 C 17,75 32,63 50,63 C 68,63 83,75 84,100 Z"
              className="fill-white dark:fill-[#B0B3B8]"
            />
          </svg>
        </div>
      ) : (
        <img
          src={src}
          alt={name || 'Avatar'}
          referrerPolicy="no-referrer"
          className="w-full h-full rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10"
          onError={() => setHasError(true)}
        />
      )}
      {isOnline && (
        <span
          className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-surface-light dark:border-surface-dark rounded-full"
          title="Đang hoạt động"
        />
      )}
    </div>
  );
};
