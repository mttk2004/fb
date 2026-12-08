import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { postApi, TrendingHashtag } from '@/features/post/api/postApi';

export const TrendingHashtagsWidget: React.FC = () => {
  const navigate = useNavigate();

  const { data: hashtags = [], isLoading } = useQuery({
    queryKey: ['posts', 'trending-hashtags'],
    queryFn: () => postApi.getTrendingHashtags(6),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark space-y-2.5 animate-pulse">
        <div className="h-3.5 w-32 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark" />
        <div className="space-y-2">
          <div className="h-6 w-full rounded-lg bg-orbi-oat/80 dark:bg-orbi-oat-dark/80" />
          <div className="h-6 w-5/6 rounded-lg bg-orbi-oat/80 dark:bg-orbi-oat-dark/80" />
          <div className="h-6 w-4/6 rounded-lg bg-orbi-oat/80 dark:bg-orbi-oat-dark/80" />
        </div>
      </div>
    );
  }

  if (hashtags.length === 0) return null;

  return (
    <div className="p-4 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark shadow-card space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
          Chủ đề nổi bật
        </span>
        <TrendingUp className="w-4 h-4 text-orbi-primary" />
      </div>

      <div className="space-y-1">
        {hashtags.map((item: TrendingHashtag) => (
          <button
            key={item.tag}
            type="button"
            onClick={() => navigate(`/search?q=${encodeURIComponent(item.tag)}&tab=posts`)}
            className="w-full flex items-center justify-between gap-2 px-2 -mx-2 py-1.5 rounded-xl hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors text-left group cursor-pointer"
          >
            <span className="text-xs font-semibold text-orbi-primary group-hover:underline truncate">
              #{item.tag.replace(/^#/, '')}
            </span>
            <span className="font-mono text-[11px] font-medium text-orbi-muted dark:text-[#9A9086] shrink-0">
              {item.count}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
