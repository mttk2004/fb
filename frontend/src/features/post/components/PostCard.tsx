import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as m from 'motion/react-m';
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
  priority?: boolean;
  onAuthorClick?: (userId: string) => void;
}

const PostCardComponent: React.FC<PostCardProps> = ({ post, priority = false, onAuthorClick }) => {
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
    if (isAdmin) return;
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
            <Users className="w-3 h-3 text-orbi-muted dark:text-[#9A9086]" />
          </span>
        );
      case PostVisibility.PRIVATE:
        return (
          <span title="Chỉ mình tôi">
            <Lock className="w-3 h-3 text-orbi-muted dark:text-[#9A9086]" />
          </span>
        );
      case PostVisibility.PUBLIC:
      default:
        return (
          <span title="Công khai">
            <Globe className="w-3 h-3 text-orbi-muted dark:text-[#9A9086]" />
          </span>
        );
    }
  };

  return (
    <m.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="bg-surface-light dark:bg-surface-dark rounded-2xl shadow-card border border-divider-light dark:border-divider-dark p-5 space-y-3.5 transition-colors"
    >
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
            <h3 className="font-display font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB] group-hover:text-orbi-primary transition-colors leading-tight flex items-center gap-1.5">
              <span className={post.author?.isVerified ? 'font-bold' : ''}>
                {authorName}
              </span>
              {post.author?.isVerified && <VerifiedBadge size="sm" />}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-orbi-muted dark:text-[#9A9086] mt-0.5">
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
              className="p-1.5 rounded-full hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-muted dark:text-[#9A9086] transition-colors cursor-pointer"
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
                <div className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl bg-surface-light dark:bg-surface-dark shadow-popover border border-divider-light dark:border-divider-dark p-1.5 z-20 animate-scale-in text-xs">
                  {!isPrivacySubmenu ? (
                    <>
                      {isAuthor && (
                        <>
                          <button
                            onClick={() => setIsPrivacySubmenu(true)}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-xl font-medium text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-left transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <Shield className="w-4 h-4 text-orbi-muted dark:text-[#9A9086]" />
                              <span>Đổi quyền riêng tư</span>
                            </div>
                            <span>
                              {getVisibilityIcon(post.visibility)}
                            </span>
                          </button>
                          <div className="h-px bg-divider-light/80 dark:bg-divider-dark my-1" />
                        </>
                      )}
                      <button
                        onClick={() => {
                          setIsMenuOpen(false);
                          setIsDeleteModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl font-semibold text-[#93000A] dark:text-rose-300 hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 text-left transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{isAdmin && !isAuthor ? 'Xóa bài viết (Quản trị viên)' : 'Xóa bài viết'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="space-y-1">
                      <div className="px-3 py-1.5 text-caption font-semibold text-orbi-muted dark:text-[#9A9086] flex items-center justify-between border-b border-divider-light/80 dark:border-divider-dark mb-1">
                        <span>Ai có thể xem bài viết?</span>
                        <button
                          onClick={() => setIsPrivacySubmenu(false)}
                          className="text-orbi-primary hover:underline text-micro"
                        >
                          Quay lại
                        </button>
                      </div>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.PUBLIC)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors ${
                          post.visibility === PostVisibility.PUBLIC ? 'font-semibold text-orbi-primary' : 'text-orbi-ink dark:text-[#E7E3D9]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-orbi-muted" />
                          <div>
                            <p>Công khai</p>
                            <p className="text-micro text-orbi-muted/80 font-normal">Bất kỳ ai trên Orbi</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.PUBLIC && <Check className="w-4 h-4 text-orbi-primary" />}
                      </button>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.FRIENDS_ONLY)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors ${
                          post.visibility === PostVisibility.FRIENDS_ONLY ? 'font-semibold text-orbi-primary' : 'text-orbi-ink dark:text-[#E7E3D9]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-orbi-muted" />
                          <div>
                            <p>Bạn bè</p>
                            <p className="text-micro text-orbi-muted/80 font-normal">Chỉ bạn bè của bạn</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.FRIENDS_ONLY && <Check className="w-4 h-4 text-orbi-primary" />}
                      </button>

                      <button
                        onClick={() => updatePrivacyMutation.mutate(PostVisibility.PRIVATE)}
                        disabled={updatePrivacyMutation.isPending}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark transition-colors ${
                          post.visibility === PostVisibility.PRIVATE ? 'font-semibold text-orbi-primary' : 'text-orbi-ink dark:text-[#E7E3D9]'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-orbi-muted" />
                          <div>
                            <p>Chỉ mình tôi</p>
                            <p className="text-micro text-orbi-muted/80 font-normal">Chỉ riêng bạn có thể xem</p>
                          </div>
                        </div>
                        {post.visibility === PostVisibility.PRIVATE && <Check className="w-4 h-4 text-orbi-primary" />}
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
        <p className="text-[14.5px] text-orbi-ink dark:text-[#F5F1EB] leading-relaxed whitespace-pre-wrap break-words">
          <RichTextContent text={post.content} />
        </p>
      )}

      {/* Media Grid */}
      {post.mediaUrls && post.mediaUrls.length > 0 && (
        <MediaGrid mediaUrls={post.mediaUrls} priority={priority} />
      )}

      {/* Stats Bar */}
      {(likesCountLocally > 0 || post.commentsCount > 0) && (
        <div className="flex items-center justify-between text-xs text-orbi-muted dark:text-[#9A9086] pt-0.5">
          <div className="flex items-center gap-1.5">
            {likesCountLocally > 0 && (
              <button
                onClick={() => setIsLikesModalOpen(true)}
                className="flex items-center gap-1.5 font-semibold text-orbi-primary hover:underline focus:outline-hidden cursor-pointer"
              >
                <span className="w-4 h-4 rounded-full bg-orbi-primary text-white flex items-center justify-center">
                  <ThumbsUp className="w-2.5 h-2.5 fill-white" />
                </span>
                <span>{likesCountLocally}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            {post.commentsCount > 0 && (
              <button
                onClick={() => setShowComments(!showComments)}
                className="hover:underline font-medium cursor-pointer"
              >
                {post.commentsCount} bình luận
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pill Action Bar: Like (ẩn với Admin ở chế độ chỉ đọc) / Comment / Share */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider-light/60 dark:border-divider-dark">
        <div className="flex items-center gap-2">
          {!isAdmin && (
            <m.button
              type="button"
              onClick={handleLikeClick}
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                isLikedLocally
                  ? 'bg-orbi-primary/15 text-orbi-primary dark:bg-orbi-primary/25 dark:text-[#F29A79]'
                  : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
              }`}
            >
              <m.span
                className="inline-flex items-center justify-center"
                animate={
                  isLikePopping
                    ? { scale: [1, 1.38, 0.94, 1.06, 1], rotate: [0, -16, 8, 0] }
                    : { scale: 1, rotate: 0 }
                }
                transition={{ duration: 0.42, ease: 'easeOut' }}
              >
                <ThumbsUp
                  className={`w-3.5 h-3.5 ${
                    isLikedLocally ? 'fill-orbi-primary dark:fill-[#F29A79]' : ''
                  }`}
                />
              </m.span>
              <span>Thích</span>
            </m.button>
          )}

          <button
            onClick={() => setShowComments(!showComments)}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              showComments
                ? 'bg-orbi-oat-hover dark:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB]'
                : 'bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-ink dark:text-[#E7E3D9] hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover'
            }`}
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{isAdmin ? 'Xem bình luận' : 'Bình luận'}</span>
          </button>
        </div>

        <button
          onClick={() => {
            const postUrl = `${window.location.origin}/posts/${post.id}`;
            navigator.clipboard.writeText(postUrl);
            toast.success('Đã sao chép liên kết bài viết');
          }}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-orbi-muted dark:text-[#B5ABA1] hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark hover:text-orbi-ink dark:hover:text-[#F5F1EB] text-xs font-semibold transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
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
        message="Bạn có chắc chắn muốn xóa bài viết này không? Bài viết và toàn bộ ảnh, tương tác liên quan sẽ bị xóa vĩnh viễn."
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
    </m.article>
  );
};

export const PostCard = React.memo(PostCardComponent);
