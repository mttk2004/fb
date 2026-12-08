import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import * as m from 'motion/react-m';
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
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';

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
    <div className="max-w-3xl mx-auto w-full space-y-5 pb-8">
      {/* Page Header & Search Pill */}
      <div className="space-y-4">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-orbi-ink dark:text-[#F5F1EB]">
          Tìm kiếm trên Orbi
        </h1>

        <form onSubmit={handleSearchSubmit} className="relative flex items-center">
          <Search className="w-4 h-4 text-orbi-muted absolute left-4 pointer-events-none" />
          <input
            type="text"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Tìm kiếm người dùng, bài viết, #hashtag..."
            className="w-full h-12 pl-11 pr-28 rounded-full bg-surface-light dark:bg-surface-dark text-sm text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/70 border border-divider-light dark:border-divider-dark focus:border-orbi-primary focus:ring-2 focus:ring-orbi-primary/20 focus:outline-hidden shadow-card transition-all"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            className="absolute right-1.5 px-5 py-2 font-semibold"
          >
            Tìm kiếm
          </Button>
        </form>

        {/* Pill Tab Filters */}
        <div className="flex items-center gap-2 pb-3 border-b border-divider-light dark:border-divider-dark">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`relative flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'posts'
                ? 'text-white'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            {activeTab === 'posts' && (
              <m.span
                layoutId="search-active-tab-pill"
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                className="absolute inset-0 rounded-full bg-orbi-primary shadow-xs"
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <FileText className="w-3.5 h-3.5" />
              <span>Bài viết</span>
              <span className="font-mono text-[11px] opacity-85">{posts.length}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`relative flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'text-white'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            {activeTab === 'users' && (
              <m.span
                layoutId="search-active-tab-pill"
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                className="absolute inset-0 rounded-full bg-orbi-primary shadow-xs"
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <Users className="w-3.5 h-3.5" />
              <span>Mọi người</span>
              <span className="font-mono text-[11px] opacity-85">{users.length}</span>
            </span>
          </button>
        </div>
      </div>

      {/* Results Content */}
      <m.div
        key={activeTab}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="space-y-3"
      >
        {activeTab === 'users' ? (
          isLoadingUsers ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-center justify-between p-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-12 h-12 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="w-36 h-4" />
                      <Skeleton className="w-24 h-3" />
                    </div>
                  </div>
                  <Skeleton className="w-24 h-8 rounded-full" />
                </div>
              ))}
            </div>
          ) : users.length === 0 ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-12 text-center text-orbi-muted">
              <Users className="w-12 h-12 mx-auto text-orbi-muted/40 mb-2" />
              <p className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Không tìm thấy người dùng phù hợp
              </p>
              <p className="text-xs text-orbi-muted mt-1">
                Hãy thử tìm kiếm với tên hoặc username khác.
              </p>
            </div>
          ) : (
            <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark divide-y divide-divider-light/70 dark:divide-divider-dark shadow-card overflow-hidden">
              {users.map((user: UserSearchResult) => {
                const isVerified = Boolean(user.isVerified);
                const userSlug = user.username || user.userId || user.id;

                return (
                  <div
                    key={user.id || user.userId}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-orbi-oat/40 dark:hover:bg-orbi-oat-dark/40 transition-colors"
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
                        <h3 className="font-display text-sm sm:text-base font-bold text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1.5">
                          <span className="truncate">{user.fullName || user.username}</span>
                          {isVerified && <VerifiedBadge size="sm" />}
                        </h3>
                        <p className="text-xs text-orbi-muted dark:text-[#9A9086] truncate">@{user.username}</p>
                        {isVerified && (
                          <div className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#D8EDE1] dark:bg-[#1F372B] text-[#1E4634] dark:text-[#A9D7BE]">
                            <Sparkles className="w-2.5 h-2.5 text-[#3C6753] dark:text-[#6EC299]" />
                            <span>Verified</span>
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
            <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-4 space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="space-y-2 p-2">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <Skeleton className="w-32 h-4" />
                  </div>
                  <Skeleton className="w-full h-16 rounded-xl" />
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-12 text-center text-orbi-muted">
              <FileText className="w-12 h-12 mx-auto text-orbi-muted/40 mb-2" />
              <p className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB]">
                Không tìm thấy bài viết phù hợp
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {posts.map((post: PostSearchResult) => (
                <div
                  key={post.id}
                  onClick={() => navigate(`/posts/${post.id}`)}
                  className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-divider-light dark:border-divider-dark p-5 shadow-card hover:border-orbi-primary/60 cursor-pointer transition-all flex items-start justify-between gap-4 group"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar
                        src={post.authorAvatarUrl}
                        name={post.authorName || 'Người dùng'}
                        size="sm"
                      />
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-bold text-orbi-ink dark:text-[#F5F1EB] group-hover:text-orbi-primary transition-colors">
                          {post.authorName || 'Người dùng Orbi'}
                        </p>
                        {post.createdAt && (
                          <p
                            title={formatFullDateTime(post.createdAt)}
                            className="text-micro text-orbi-muted dark:text-[#9A9086]"
                          >
                            · {formatRelativeTime(post.createdAt)}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-orbi-ink/90 dark:text-[#E7E3D9] leading-relaxed whitespace-pre-wrap line-clamp-3">
                      {post.content}
                    </p>
                  </div>

                  {post.mediaUrls && post.mediaUrls.length > 0 ? (
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light/60 dark:border-divider-dark shrink-0">
                      <img
                        src={post.mediaUrls[0]}
                        alt="Media"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <ExternalLink className="w-4 h-4 text-orbi-muted group-hover:text-orbi-primary transition-colors shrink-0 mt-1" />
                  )}
                </div>
              ))}
            </div>
          )
        )}
      </m.div>
    </div>
  );
};
