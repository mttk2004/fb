import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { postApi } from '@/features/post/api/postApi';
import { PostCard } from '@/features/post/components/PostCard';
import { Skeleton } from '@/components/ui/Skeleton';

export const PostDetailView: React.FC = () => {
  const { postId } = useParams<{ postId: string }>();
  const navigate = useNavigate();

  const { data: post, isLoading, error } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => postApi.getPostById(postId!),
    enabled: Boolean(postId),
  });

  return (
    <div className="space-y-4 max-w-2xl mx-auto">
      {/* Back button */}
      <button
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-body-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại</span>
      </button>

      {isLoading ? (
        <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-4 space-y-4 shadow-card">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-full" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-1/4" />
            </div>
          </div>
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : error || !post ? (
        <div className="bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark p-8 text-center space-y-3 shadow-card">
          <AlertCircle className="w-12 h-12 mx-auto text-amber-500" />
          <h3 className="text-body font-bold text-slate-900 dark:text-slate-100">
            Không tìm thấy bài viết
          </h3>
          <p className="text-body-sm text-slate-500 max-w-sm mx-auto">
            Bài viết này có thể đã bị xóa, bị thay đổi quyền riêng tư hoặc bạn không có quyền xem.
          </p>
          <button
            onClick={() => navigate('/')}
            className="px-4 py-2 rounded-lg bg-fb-primary text-white text-body-sm font-semibold hover:bg-fb-primary-hover transition-colors inline-block"
          >
            Về trang chủ
          </button>
        </div>
      ) : (
        <PostCard
          post={post}
          onAuthorClick={(authorSlugOrId) => {
            const target = post.author?.username || authorSlugOrId;
            if (target) {
              navigate(`/profile/${target}`);
            }
          }}
        />
      )}
    </div>
  );
};
