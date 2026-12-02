import React from 'react';

export const PostCardSkeleton: React.FC = () => {
  return (
    <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark shadow-card p-4 space-y-3.5 animate-pulse">
      {/* Header: Avatar + Author + Time */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700/80 shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-36 rounded-md bg-slate-200 dark:bg-slate-700/80" />
          <div className="h-2.5 w-20 rounded-md bg-slate-200/80 dark:bg-slate-700/60" />
        </div>
      </div>

      {/* Content lines */}
      <div className="space-y-2 pt-1">
        <div className="h-3 w-full rounded-md bg-slate-200 dark:bg-slate-700/80" />
        <div className="h-3 w-5/6 rounded-md bg-slate-200 dark:bg-slate-700/80" />
        <div className="h-3 w-2/3 rounded-md bg-slate-200/80 dark:bg-slate-700/60" />
      </div>

      {/* Media placeholder */}
      <div className="h-56 w-full rounded-xl bg-slate-200/90 dark:bg-slate-800/80" />

      {/* Action bar */}
      <div className="pt-2 border-t border-divider-light/40 dark:border-divider-dark flex items-center justify-around gap-3">
        <div className="h-7 flex-1 rounded-lg bg-slate-200/80 dark:bg-slate-700/60" />
        <div className="h-7 flex-1 rounded-lg bg-slate-200/80 dark:bg-slate-700/60" />
        <div className="h-7 flex-1 rounded-lg bg-slate-200/80 dark:bg-slate-700/60" />
      </div>
    </div>
  );
};

export const ProfileSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 max-w-4xl mx-auto animate-pulse">
      <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light/60 dark:border-divider-dark overflow-hidden shadow-card">
        {/* Cover */}
        <div className="h-48 sm:h-64 w-full bg-slate-200 dark:bg-slate-800" />
        {/* Avatar + Name */}
        <div className="px-6 pb-5 -mt-12 flex flex-col sm:flex-row sm:items-end gap-4">
          <div className="w-28 h-28 rounded-full bg-slate-300 dark:bg-slate-700 ring-4 ring-surface-light dark:ring-surface-dark shrink-0" />
          <div className="flex-1 space-y-2.5 pb-1">
            <div className="h-6 w-48 rounded-lg bg-slate-200 dark:bg-slate-700" />
            <div className="h-3.5 w-32 rounded-md bg-slate-200/80 dark:bg-slate-700/70" />
          </div>
        </div>
      </div>
      <PostCardSkeleton />
    </div>
  );
};
