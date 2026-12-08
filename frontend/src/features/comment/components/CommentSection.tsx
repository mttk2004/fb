import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { CommentItem } from '@/features/comment/components/CommentItem';
import { postApi } from '@/features/post/api/postApi';
import { adminApi } from '@/features/admin/api/adminApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { CommentResponse } from '@/types';
import { toast } from 'sonner';

interface CommentSectionProps {
  postId: string;
}

export const CommentSection: React.FC<CommentSectionProps> = ({ postId }) => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const isAdmin = currentUser?.role === 'ROLE_ADMIN';
  const [inputText, setInputText] = useState('');
  const [commentToDeleteId, setCommentToDeleteId] = useState<string | null>(null);

  const { data: comments = [], isLoading } = useQuery({
    queryKey: ['comments', postId],
    queryFn: () => postApi.getComments(postId),
  });

  const createCommentMutation = useMutation({
    mutationFn: (payload: { content: string; parentId?: string | null }) =>
      postApi.createComment(postId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['comment-replies', postId] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setInputText('');
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) =>
      isAdmin ? adminApi.deleteComment(postId, commentId) : postApi.deleteComment(postId, commentId),
    onSuccess: () => {
      toast.success(isAdmin ? 'Quản trị viên đã xóa bình luận vi phạm' : 'Đã xóa bình luận');
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['comment-replies', postId] });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      setCommentToDeleteId(null);
    },
    onError: () => {
      toast.error('Không thể xóa bình luận');
      setCommentToDeleteId(null);
    },
  });

  const updateCommentMutation = useMutation({
    mutationFn: ({ commentId, content }: { commentId: string; content: string }) =>
      postApi.updateComment(postId, commentId, { content }),
    onSuccess: () => {
      toast.success('Đã cập nhật bình luận');
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['comment-replies', postId] });
    },
    onError: () => {
      toast.error('Không thể cập nhật bình luận');
    },
  });

  const likeCommentMutation = useMutation({
    mutationFn: ({ commentId, isLiked }: { commentId: string; isLiked: boolean }) =>
      isLiked ? postApi.unlikeComment(postId, commentId) : postApi.likeComment(postId, commentId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['comment-replies', postId] });
    },
    onError: () => {
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['comment-replies', postId] });
    },
  });

  const handleLikeToggle = (commentId: string, isLiked: boolean) => {
    if (isAdmin) return;
    likeCommentMutation.mutate({ commentId, isLiked });
  };

  const handleSendTopComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdmin || !inputText.trim()) return;
    createCommentMutation.mutate({ content: inputText });
  };

  const handleSendReply = (parentId: string, content: string) => {
    if (isAdmin) return;
    createCommentMutation.mutate({ content, parentId });
  };

  return (
    <div className="p-3.5 rounded-2xl bg-orbi-oat dark:bg-orbi-oat-dark/80 border border-divider-light/70 dark:border-divider-dark space-y-3">
      {/* Comments List */}
      {isLoading ? (
        <div className="py-2 text-xs text-orbi-muted dark:text-[#9A9086]">Đang tải bình luận...</div>
      ) : comments.length === 0 ? (
        <div className="py-1 text-center text-xs text-orbi-muted dark:text-[#9A9086]">
          Hãy là người đầu tiên bình luận về bài viết này.
        </div>
      ) : (
        <div className="space-y-3">
          {comments.map((comment: CommentResponse) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              postId={postId}
              onLikeToggle={handleLikeToggle}
              onDelete={(id) => setCommentToDeleteId(id)}
              onReplySubmit={handleSendReply}
              onUpdate={(commentId, content) =>
                updateCommentMutation.mutate({ commentId, content })
              }
            />
          ))}
        </div>
      )}

      {/* Input box (ẩn với Admin ở chế độ chỉ đọc & kiểm duyệt) */}
      {isAdmin ? (
        <div className="pt-1 text-center text-caption text-orbi-muted dark:text-[#9A9086]">
          Chế độ chỉ đọc — Quản trị viên không gửi bình luận hoặc tương tác thay người dùng.
        </div>
      ) : (
        <form onSubmit={handleSendTopComment} className="flex items-center gap-2 pt-1">
          <Avatar src={currentUser?.avatarUrl} name={currentUser?.fullName || 'User'} size="sm" />
          <div className="flex-1 relative">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Viết bình luận công khai..."
              className="w-full h-9 pl-4 pr-10 rounded-full bg-surface-light dark:bg-surface-dark text-xs text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/70 dark:placeholder-[#8E847A] border border-divider-light dark:border-divider-dark focus:outline-hidden focus:ring-2 focus:ring-orbi-primary/30 focus:border-orbi-primary/50"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || createCommentMutation.isPending}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-orbi-primary hover:text-orbi-primary-hover disabled:text-orbi-muted/40 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* Delete Comment Confirm Modal */}
      <ConfirmModal
        isOpen={Boolean(commentToDeleteId)}
        onClose={() => setCommentToDeleteId(null)}
        onConfirm={() => {
          if (commentToDeleteId) {
            deleteCommentMutation.mutate(commentToDeleteId);
          }
        }}
        title="Xóa bình luận?"
        message="Bạn có chắc chắn muốn xóa bình luận này không? Bình luận sẽ bị gỡ bỏ vĩnh viễn khỏi bài viết."
        confirmText="Xóa"
        cancelText="Hủy"
        isLoading={deleteCommentMutation.isPending}
      />
    </div>
  );
};
