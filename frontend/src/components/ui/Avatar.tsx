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

  const neonInsetClasses = {
    xs: '-inset-[1px]',
    sm: '-inset-[1.5px]',
    md: '-inset-[1.5px]',
    lg: '-inset-[2px]',
    xl: '-inset-[2.5px]',
    '2xl': '-inset-[3px]',
  };

  const innerPaddingClasses = {
    xs: 'p-[0.5px]',
    sm: 'p-[1px]',
    md: 'p-[1px]',
    lg: 'p-[1.5px]',
    xl: 'p-[1.5px]',
    '2xl': 'p-[2px]',
  };

  const showFallback = !src || hasError || (typeof src === 'string' && src.trim() === '');

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 rounded-full select-none',
        sizeClasses[size],
        className
      )}
    >
      {/* Continuously shifting animated neon border for verified users */}
      {isVerified && (
        <div
          className={cn(
            'absolute rounded-full overflow-hidden pointer-events-none z-0 neon-glow-sm',
            neonInsetClasses[size]
          )}
        >
          <div className="w-[200%] h-[200%] -top-[50%] -left-[50%] absolute animate-neon-spin bg-[conic-gradient(from_0deg,#00f0ff,#0070f3,#7928ca,#ff0080,#ff4d4d,#00dfd8,#00f0ff)]" />
        </div>
      )}

      {/* Inner Avatar Container: When verified, has background padding to create clean gap separator */}
      <div
        className={cn(
          'relative z-10 w-full h-full rounded-full overflow-hidden flex items-center justify-center',
          isVerified && innerPaddingClasses[size],
          isVerified && 'bg-surface-light dark:bg-surface-dark'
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
      </div>

      {isOnline && (
        <span
          className="absolute bottom-0 right-0 z-20 w-3 h-3 bg-emerald-500 border-2 border-surface-light dark:border-surface-dark rounded-full"
          title="Đang hoạt động"
        />
      )}
    </div>
  );
};
