import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Flame, Hash } from 'lucide-react';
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
      <div className="p-3.5 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark space-y-2.5 animate-pulse">
        <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-700" />
        <div className="space-y-2">
          <div className="h-7 w-full rounded-lg bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-7 w-5/6 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-7 w-4/6 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  if (hashtags.length === 0) return null;

  return (
    <div className="p-3.5 rounded-2xl bg-surface-light dark:bg-surface-dark border border-divider-light/60 dark:border-divider-dark shadow-card space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
        <Flame className="w-3.5 h-3.5 text-orange-500" />
        <span>Chủ đề nổi bật</span>
      </div>

      <div className="space-y-1">
        {hashtags.map((item: TrendingHashtag) => (
          <button
            key={item.tag}
            type="button"
            onClick={() => navigate(`/search?q=${encodeURIComponent(item.tag)}&tab=posts`)}
            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-left group cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold text-fb-primary group-hover:underline truncate">
              <Hash className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{item.tag.replace(/^#/, '')}</span>
            </span>
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0">
              {item.count} bài
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
