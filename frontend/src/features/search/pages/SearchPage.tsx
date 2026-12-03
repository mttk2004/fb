import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  Users,
  FileText,
  UserCheck,
  UserPlus,
  ArrowRight,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { searchApi, UserSearchResult, PostSearchResult } from '@/features/search/api/searchApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatRelativeTime } from '@/lib/utils';

export const SearchPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawQuery = searchParams.get('q') || '';
  const tabParam = searchParams.get('tab');
  const [localQuery, setLocalQuery] = useState(rawQuery);
  const [activeTab, setActiveTab] = useState<'users' | 'posts'>(
    tabParam === 'posts' || rawQuery.trim().startsWith('#') ? 'posts' : 'users'
  );

  useEffect(() => {
    setLocalQuery(rawQuery);
    if (tabParam === 'posts' || rawQuery.trim().startsWith('#')) {
      setActiveTab('posts');
    } else if (tabParam === 'users') {
      setActiveTab('users');
    }
  }, [rawQuery, tabParam]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (localQuery.trim()) {
      setSearchParams({ q: localQuery.trim() });
    }
  };

  // 1. Search Users
  const { data: users = [], isLoading: isLoadingUsers } = useQuery({
    queryKey: ['search', 'full-page-users', rawQuery],
    queryFn: () => searchApi.searchUsers(rawQuery, 0, 30),
    enabled: rawQuery.trim().length > 0,
  });

  // 2. Search Posts
  const { data: posts = [], isLoading: isLoadingPosts } = useQuery({
    queryKey: ['search', 'full-page-posts', rawQuery],
    queryFn: () => searchApi.searchPosts(rawQuery, 0, 30),
    enabled: rawQuery.trim().length > 0,
  });

  return (
    <div className="max-w-3xl mx-auto w-full space-y-4 py-2 sm:py-4 px-2 sm:px-0">
      {/* Header Search Box */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Tìm kiếm người dùng hoặc bài viết..."
              className="w-full h-10 pl-9 pr-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 border border-transparent focus:border-fb-primary focus:bg-white dark:focus:bg-slate-900 focus:outline-hidden transition-all"
            />
          </div>
          <Button type="submit" variant="primary" size="md" className="shrink-0 font-semibold">
            Tìm kiếm
          </Button>
        </form>

        {/* Tab Filters */}
        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-divider-light/60 dark:border-divider-dark">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'users'
                ? 'bg-fb-primary text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Mọi người ({users.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'posts'
                ? 'bg-fb-primary text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Bài viết ({posts.length})</span>
          </button>
        </div>
      </div>

      {/* Results Content */}
      <div className="space-y-3">
        {activeTab === 'users' ? (
          isLoadingUsers ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center justify-between p-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-12 h-12 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="w-36 h-4" />
                      <Skeleton className="w-24 h-3" />
                    </div>
                  </div>
                  <Skeleton className="w-24 h-8 rounded-lg" />
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-12 text-center text-slate-500">
              <Users className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Không tìm thấy người dùng phù hợp
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Hãy thử tìm kiếm với tên hoặc username khác.
              </p>
            </div>
          ) : (
            <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark divide-y divide-divider-light/40 dark:divide-divider-dark/40 shadow-card">
              {users.map((user: UserSearchResult) => {
                const isVerified = Boolean(user.isVerified);
                const userSlug = user.username || user.userId || user.id;

                return (
                  <div
                    key={user.id || user.userId}
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div
                      onClick={() => navigate(`/profile/${userSlug}`)}
                      className="flex items-center gap-3.5 cursor-pointer group min-w-0 flex-1"
                    >
                      <Avatar
                        src={user.avatarUrl}
                        name={user.fullName || user.username}
                        size="lg"
                        isVerified={isVerified}
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate group-hover:underline group-hover:text-fb-primary transition-colors flex items-center gap-1.5">
                          <span className={isVerified ? 'font-bold text-slate-900 dark:text-white' : ''}>
                            {user.fullName || user.username}
                          </span>
                          {isVerified && <VerifiedBadge size="sm" />}
                        </h3>
                        <p className="text-xs text-slate-400 truncate">@{user.username}</p>
                        {isVerified && (
                          <div className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-fb-primary border border-blue-200/80 dark:border-blue-900/60">
                            <Sparkles className="w-2.5 h-2.5 text-fb-primary" />
                            <span>Meta Verified</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/profile/${userSlug}`)}
                      rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                      className="text-xs font-semibold shrink-0"
                    >
                      Xem trang cá nhân
                    </Button>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          /* Posts Tab */
          isLoadingPosts ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="space-y-2 p-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <Skeleton className="w-32 h-4" />
                  </div>
                  <Skeleton className="w-full h-16 rounded-lg" />
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-12 text-center text-slate-500">
              <FileText className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Không tìm thấy bài viết phù hợp
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post: PostSearchResult) => (
                <div
                  key={post.id}
                  onClick={() => navigate(`/posts/${post.id}`)}
                  className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 shadow-card hover:border-fb-primary/60 cursor-pointer transition-all space-y-2.5 group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        src={post.authorAvatarUrl}
                        name={post.authorName || 'Người dùng'}
                        size="sm"
                      />
                      <div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-fb-primary transition-colors">
                          {post.authorName || 'Người dùng Facebook'}
                        </p>
                        {post.createdAt && (
                          <p className="text-micro text-slate-400">
                            {formatRelativeTime(post.createdAt)}
                          </p>
                        )}
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-fb-primary transition-colors" />
                  </div>

                  <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {post.content}
                  </p>

                  {post.mediaUrls && post.mediaUrls.length > 0 && (
                    <div className="rounded-lg overflow-hidden max-h-60 bg-black/5">
                      <img
                        src={post.mediaUrls[0]}
                        alt="Media"
                        className="w-full h-full object-cover max-h-60"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
};
