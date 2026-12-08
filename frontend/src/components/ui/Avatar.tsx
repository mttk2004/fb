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
    xs: '-inset-[1.5px]',
    sm: '-inset-[2px]',
    md: '-inset-[2px]',
    lg: '-inset-[2.5px]',
    xl: '-inset-[3px]',
    '2xl': '-inset-[3.5px]',
  };

  const innerPaddingClasses = {
    xs: 'p-[1px]',
    sm: 'p-[1.5px]',
    md: 'p-[1.5px]',
    lg: 'p-[2px]',
    xl: 'p-[2px]',
    '2xl': 'p-[2.5px]',
  };

  const showFallback = !src || hasError || (typeof src === 'string' && src.trim() === '');

  const getInitials = (rawName?: string | null) => {
    if (!rawName || !rawName.trim()) return 'O';
    const words = rawName.trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[words.length - 1][0]).toUpperCase();
  };

  const fallbackPalette = (() => {
    const str = name || 'O';
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
    const palettes = [
      'bg-[#E7E3D9] text-[#574E47] dark:bg-[#332D28] dark:text-[#E7E3D9]',
      'bg-[#D8EDE1] text-[#1E4634] dark:bg-[#1F372B] dark:text-[#A9D7BE]',
      'bg-[#D6EFFA] text-[#003547] dark:bg-[#1B3340] dark:text-[#A4D8EE]',
      'bg-[#F3E2D8] text-[#7E2A0E] dark:bg-[#3A251D] dark:text-[#E9B49E]',
    ];
    return palettes[Math.abs(hash) % palettes.length];
  })();

  return (
    <div
      className={cn(
        'relative inline-flex items-center justify-center shrink-0 rounded-full select-none',
        sizeClasses[size],
        className
      )}
    >
      {/* Luminous rotating Editorial Aura Ring for verified users (Terracotta · Burnished Gold · Warm Jade) */}
      {isVerified && (
        <div
          className={cn(
            'absolute rounded-full overflow-hidden pointer-events-none z-0 verified-aura-sm',
            neonInsetClasses[size]
          )}
        >
          <div className="w-[200%] h-[200%] -top-[50%] -left-[50%] absolute animate-neon-spin bg-[conic-gradient(from_0deg,#973311,#E07A2F,#F59E0B,#FDE68A,#3C6753,#10B981,#D97706,#973311)]" />
        </div>
      )}

      {/* Inner Avatar Container */}
      <div
        className={cn(
          'relative z-10 w-full h-full rounded-full overflow-hidden flex items-center justify-center',
          isVerified && innerPaddingClasses[size],
          isVerified && 'bg-surface-light dark:bg-surface-dark'
        )}
      >
        {showFallback ? (
          <div
            className={cn(
              'w-full h-full rounded-full overflow-hidden flex items-center justify-center font-display font-semibold tracking-tight ring-1 ring-black/5 dark:ring-white/10',
              fallbackPalette
            )}
            title={name || 'Người dùng Orbi'}
          >
            {getInitials(name)}
          </div>
        ) : (
          <img
            src={src}
            alt={name || 'Avatar'}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-full object-cover ring-1 ring-black/5 dark:ring-white/10"
            onError={() => setHasError(true)}
          />
        )}
      </div>

      {isOnline && (
        <span
          className="absolute bottom-0 right-0 z-20 w-2.5 h-2.5 bg-[#3C6753] dark:bg-[#5BA07F] border-2 border-surface-light dark:border-surface-dark rounded-full"
          title="Đang hoạt động"
        />
      )}
    </div>
  );
};
