import React, { useEffect, useRef } from 'react';
import { PostCardSkeleton } from '@/components/ui/PostCardSkeleton';

interface InfiniteScrollTriggerProps {
  hasNextPage?: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

export const InfiniteScrollTrigger: React.FC<InfiniteScrollTriggerProps> = ({
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
}) => {
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || typeof IntersectionObserver === 'undefined') {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: '240px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  if (!hasNextPage) return null;

  return (
    <div ref={sentinelRef} className="pt-2 space-y-3">
      {isFetchingNextPage ? (
        <PostCardSkeleton />
      ) : (
        <div className="text-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="px-4 py-2 rounded-xl bg-surface-light dark:bg-surface-dark border border-divider-light/80 dark:border-divider-dark text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shadow-xs"
          >
            Xem thêm bài viết cũ hơn
          </button>
        </div>
      )}
    </div>
  );
};
