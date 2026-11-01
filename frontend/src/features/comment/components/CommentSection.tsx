import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { CommentItem } from '@/features/comment/components/CommentItem';
import { postApi } from '@/features/post/api/postApi';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { CommentResponse } from '@/types';
import { toast } from 'sonner';

interface CommentSectionProps {
  postId: string;
}

export const CommentSection: React.FC<CommentSectionProps> = ({ postId }) => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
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
    mutationFn: (commentId: string) => postApi.deleteComment(postId, commentId),
    onSuccess: () => {
      toast.success('Đã xóa bình luận');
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
    likeCommentMutation.mutate({ commentId, isLiked });
  };

  const handleSendTopComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    createCommentMutation.mutate({ content: inputText });
  };

  const handleSendReply = (parentId: string, content: string) => {
    createCommentMutation.mutate({ content, parentId });
  };

  return (
    <div className="pt-3 border-t border-divider-light/40 dark:border-divider-dark space-y-3">
      {/* Input box */}
      <form onSubmit={handleSendTopComment} className="flex items-center gap-2">
        <Avatar src={currentUser?.avatarUrl} name={currentUser?.fullName || 'User'} size="sm" />
        <div className="flex-1 relative">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Viết bình luận công khai..."
            className="w-full h-9 pl-3.5 pr-10 rounded-full bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 border-none focus:ring-1 focus:ring-fb-primary"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || createCommentMutation.isPending}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-fb-primary hover:text-fb-primary-hover disabled:text-slate-400 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>

      {/* Comments List */}
      {isLoading ? (
        <div className="py-2 text-xs text-slate-400">Đang tải bình luận...</div>
      ) : comments.length === 0 ? (
        <div className="py-1 text-center text-xs text-slate-400">
          Hãy là người đầu tiên bình luận về bài viết này.
        </div>
      ) : (
        <div className="space-y-3 pt-1">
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
