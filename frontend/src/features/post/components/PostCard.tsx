import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ThumbsUp,
  MessageCircle,
  Share2,
  Globe,
  Users,
  Lock,
  MoreHorizontal,
  Trash2,
  Shield,
  Check,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { RichTextContent } from '@/components/ui/RichTextContent';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { MediaGrid } from '@/features/post/components/MediaGrid';
import { CommentSection } from '@/features/comment/components/CommentSection';
import { PostResponse, PostVisibility } from '@/types';
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { PostLikesModal } from '@/features/post/components/PostLikesModal';
import { postApi } from '@/features/post/api/postApi';
import { adminApi } from '@/features/admin/api/adminApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { toast } from 'sonner';

interface PostCardProps {
  post: PostResponse;
  onAuthorClick?: (userId: string) => void;
}

export const PostCard: React.FC<PostCardProps> = ({ post, onAuthorClick }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const [showComments, setShowComments] = useState(false);
  const [isLikedLocally, setIsLikedLocally] = useState(Boolean(post.isLiked ?? post.isLikedByMe ?? false));
  const [likesCountLocally, setLikesCountLocally] = useState(post.likesCount || 0);
  const [isLikePopping, setIsLikePopping] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isPrivacySubmenu, setIsPrivacySubmenu] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isLikesModalOpen, setIsLikesModalOpen] = useState(false);

  const postAuthorId = post.author?.id || post.authorId || post.userId;
  const isAuthor = Boolean(currentUser?.userId && currentUser.userId === postAuthorId);
  const isAdmin = currentUser?.role === 'ROLE_ADMIN';
  const canManage = isAuthor || isAdmin;
  const authorName = post.author?.fullName || post.author?.displayName || 'Người dùng';

  const handleAuthorNavigation = () => {
    const target = post.author?.username || postAuthorId;
    if (onAuthorClick && target) {
      onAuthorClick(target);
      return;
    }
    if (target) {
      navigate(`/profile/${target}`);
    }
  };

  React.useEffect(() => {
    setIsLikedLocally(Boolean(post.isLiked ?? post.isLikedByMe ?? false));
    setLikesCountLocally(post.likesCount || 0);
  }, [post.isLiked, post.isLikedByMe, post.likesCount]);

  const updatePrivacyMutation = useMutation({
    mutationFn: (newVisibility: PostVisibility) =>
      postApi.updatePost(post.id, {
        content: post.content,
        visibility: newVisibility,
        mediaUrls: post.mediaUrls,
      }),
    onSuccess: () => {
      toast.success('Đã cập nhật quyền riêng tư bài viết');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setIsMenuOpen(false);
      setIsPrivacySubmenu(false);
    },
    onError: () => {
      toast.error('Không thể cập nhật quyền riêng tư');
    },
  });

  // Optimistic Like / Unlike Mutation
  const toggleLikeMutation = useMutation({
    mutationFn: async (shouldLike: boolean) => {
      if (shouldLike) {
        await postApi.likePost(post.id);
      } else {
        await postApi.unlikePost(post.id);
      }
    },
    onMutate: async (shouldLike) => {
      // Optimistically update local component state immediately
      setIsLikedLocally(shouldLike);
      setLikesCountLocally((prev) => (shouldLike ? prev + 1 : Math.max(0, prev - 1)));
    },
    onError: () => {
      // Revert if error
      setIsLikedLocally(Boolean(post.isLiked ?? post.isLikedByMe ?? false));
      setLikesCountLocally(post.likesCount || 0);
      toast.error('Không thể cập nhật lượt thích');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
    },
  });

  const deletePostMutation = useMutation({
    mutationFn: () => (isAdmin ? adminApi.deletePost(post.id) : postApi.deletePost(post.id)),
    onSuccess: () => {
      toast.success(isAdmin ? 'Quản trị viên đã xóa bài viết vi phạm' : 'Đã xóa bài viết thành công');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] });
      setIsDeleteModalOpen(false);
    },
    onError: () => {
      toast.error('Không thể xóa bài viết');
      setIsDeleteModalOpen(false);
    },
  });

  const handleLikeClick = () => {
    const nextState = !isLikedLocally;
    if (nextState) {
      setIsLikePopping(true);
      setTimeout(() => setIsLikePopping(false), 260);
    }
    toggleLikeMutation.mutate(nextState);
  };

  const getVisibilityIcon = (visibility: PostVisibility) => {
    switch (visibility) {
      case PostVisibility.FRIENDS_ONLY:
        return (
          <span title="Bạn bè">
            <Users className="w-3 h-3 text-slate-400" />
          </span>
        );
      case PostVisibility.PRIVATE:
        return (
          <span title="Chỉ mình tôi">
            <Lock className="w-3 h-3 text-slate-400" />
          </span>
        );
      case PostVisibility.PUBLIC:
      default:
        return (
          <span title="Công khai">
            <Globe className="w-3 h-3 text-slate-400" />
          </span>
        );
    }
  };

  return (
    <article className="bg-surface-light dark:bg-surface-dark rounded-2xl shadow-card hover:shadow-md/40 border border-divider-light/60 dark:border-divider-dark/80 p-4 space-y-3 transition-shadow">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div
          onClick={handleAuthorNavigation}
          className="flex items-center gap-3 cursor-pointer group"
        >
          <Avatar
            src={post.author?.avatarUrl}
            name={authorName}
            size="md"
            isVerified={post.author?.isVerified}
          />
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 group-hover:underline leading-tight flex items-center gap-1.5">
              <span className={post.author?.isVerified ? 'font-bold text-slate-900 dark:text-white' : ''}>
                {authorName}
              </span>
              {post.author?.isVerified && <VerifiedBadge size="sm" />}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-0.5">
              <span
                title={formatFullDateTime(post.createdAt)}
                className="cursor-pointer hover:underline"
              >
                {formatRelativeTime(post.createdAt)}
              </span>
              <span>·</span>
              {getVisibilityIcon(post.visibility)}
            </div>
          </div>
        </div>

        {/* 3 dots menu */}
        {canManage && (
          <div className="relative">
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Tùy chọn bài viết"
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>

            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => {
                    setIsMenuOpen(false);
                    setIsPrivacySubmenu(false);
                  }}
                />
                <div className="absolute right-0 top-full mt-1 w-56 rounded-lg bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light/60 dark:border-divider-dark py-1 z-20 animate-scale-in text-xs">
                  {!isPrivacySubmenu ? (
                    <>
                      {isAuthor && (
                        <>
                          <button
                            onClick={() => setIsPrivacySubmenu(true)}
                            className="w-full flex items-center justify-between px-3 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Shield className="w-4 h-4 text-slate-500" />
                              <span>Đổi quyền riêng tư</span>
                            </div>
                            <span className="text-slate-400">
                              {getVisibilityIcon(post.visibility)}
                            </span>
                          </button>
                          <div className="h-px bg-divider-light/60 dark:bg-divider-dark my-1" />
                        </>
                      )}
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          setIsDeleteModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 text-left transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{isAdmin && !isAuthor ? 'Xóa bài viết (Quản trị viên)' : 'Xóa bài viết'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <div className="px-3 py-1 text-caption font-semibold text-slate-400 flex items-center justify-between border-b border-divider-light/60 dark:border-divider-dark pb-1 mb-1">
                        <span>Ai có thể xem bài viết?</span>
                        <button
                          onClick={() => setIsPrivacySubmenu(false)}
                          className="text-fb-primary hover:underline text-micro"
                        >
                          Quay lại
                        </button>
                      </div>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.PUBLIC)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                          post.visibility === PostVisibility.PUBLIC ? 'font-semibold text-fb-primary' : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-slate-500" />
                          <div>
                            <p>Công khai</p>
                            <p className="text-micro text-slate-400 font-normal">Bất kỳ ai trên Facebook Mini</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.PUBLIC && <Check className="w-4 h-4 text-fb-primary" />}
                      </button>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.FRIENDS_ONLY)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                          post.visibility === PostVisibility.FRIENDS_ONLY ? 'font-semibold text-fb-primary' : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-500" />
                          <div>
                            <p>Bạn bè</p>
                            <p className="text-micro text-slate-400 font-normal">Chỉ bạn bè của bạn</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.FRIENDS_ONLY && <Check className="w-4 h-4 text-fb-primary" />}
                      </button>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.PRIVATE)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                          post.visibility === PostVisibility.PRIVATE ? 'font-semibold text-fb-primary' : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-slate-500" />
                          <div>
                            <p>Chỉ mình tôi</p>
                            <p className="text-micro text-slate-400 font-normal">Chỉ riêng bạn có thể xem</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.PRIVATE && <Check className="w-4 h-4 text-fb-primary" />}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Post Text Content */}
      {post.content && (
        <p className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
          <RichTextContent text={post.content} />
        </p>
      )}

      {/* Media Grid */}
      {post.mediaUrls && post.mediaUrls.length > 0 && (
        <MediaGrid mediaUrls={post.mediaUrls} />
      )}

      {/* Stats Bar */}
      <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
        <div className="flex items-center gap-1.5">
          {likesCountLocally > 0 && (
            <button
              onClick={() => setIsLikesModalOpen(true)}
              className="flex items-center gap-1.5 hover:underline focus:outline-hidden cursor-pointer"
            >
              <div className="w-4 h-4 rounded-full bg-fb-primary text-white flex items-center justify-center">
                <ThumbsUp className="w-2.5 h-2.5 fill-white" />
              </div>
              <span>{likesCountLocally}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-3">
          {post.commentsCount > 0 && (
            <button
              onClick={() => setShowComments(!showComments)}
              className="hover:underline"
            >
              {post.commentsCount} bình luận
            </button>
          )}
        </div>
      </div>

      <div className="h-px bg-divider-light/40 dark:bg-divider-dark" />

      {/* Action Bar: Like / Comment / Share */}
      <div className="flex items-center justify-around py-0.5">
        <button
          onClick={handleLikeClick}
          className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            isLikedLocally
              ? 'text-fb-primary hover:bg-fb-primary-soft'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ThumbsUp
            className={`w-4 h-4 transition-transform duration-200 ${
              isLikedLocally ? 'fill-fb-primary' : ''
            } ${isLikePopping ? 'scale-125 -rotate-12' : 'scale-100'}`}
          />
          <span>Thích</span>
        </button>

        <button
          onClick={() => setShowComments(!showComments)}
          className="flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Bình luận</span>
        </button>

        <button
          onClick={() => {
            const postUrl = `${window.location.origin}/posts/${post.id}`;
            navigator.clipboard.writeText(postUrl);
            toast.success('Đã sao chép liên kết bài viết');
          }}
          className="flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
        >
          <Share2 className="w-4 h-4" />
          <span>Chia sẻ</span>
        </button>
      </div>

      {/* Comment Section Drawer */}
      {showComments && <CommentSection postId={post.id} />}

      {/* Delete Post Confirm Modal */}
      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={() => deletePostMutation.mutate()}
        title="Xóa bài viết?"
        message="Bạn có chắc chắn muốn xóa bài viết này không? Bài viết và toàn bộ ảnh, tương tác liên quan sẽ bị xóa vĩnh viễn khỏi Facebook Mini."
        confirmText="Xóa bài viết"
        cancelText="Hủy"
        isLoading={deletePostMutation.isPending}
      />

      {/* Likers List Modal */}
      <PostLikesModal
        postId={post.id}
        isOpen={isLikesModalOpen}
        onClose={() => setIsLikesModalOpen(false)}
      />
    </article>
  );
};
