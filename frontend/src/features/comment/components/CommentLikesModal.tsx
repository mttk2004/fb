import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ThumbsUp } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { postApi } from '@/features/post/api/postApi';
import { UserSummary } from '@/types';

interface CommentLikesModalProps {
  postId: string;
  commentId: string | null;
  isOpen: boolean;
  onClose: () => void;
}

export const CommentLikesModal: React.FC<CommentLikesModalProps> = ({
  postId,
  commentId,
  isOpen,
  onClose,
}) => {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['comment-likes', postId, commentId],
    queryFn: () => postApi.getCommentLikes(postId, commentId!, 0, 50),
    enabled: isOpen && Boolean(postId && commentId),
  });

  const likers: UserSummary[] = data?.content || [];

  const handleUserClick = (userId: string, username?: string) => {
    onClose();
    navigate(`/profile/${username || userId}`);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Những người đã thích bình luận" maxWidth="sm">
      <div className="p-4 max-h-96 overflow-y-auto">
        {isLoading ? (
          <div className="space-y-3 py-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 animate-pulse">
                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 bg-slate-200 dark:bg-slate-700 rounded w-1/3" />
                  <div className="h-2.5 bg-slate-200 dark:bg-slate-700 rounded w-1/4" />
                </div>
              </div>
            ))}
          </div>
        ) : likers.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-body-sm">
            <ThumbsUp className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p>Chưa có lượt thích nào</p>
          </div>
        ) : (
          <div className="divide-y divide-divider-light/40 dark:divide-divider-dark/40">
            {likers.map((user) => (
              <div
                key={user.id}
                onClick={() => handleUserClick(user.id, user.username)}
                className="py-2.5 flex items-center justify-between gap-3 cursor-pointer group hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark px-2.5 rounded-xl transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative">
                    <Avatar src={user.avatarUrl || undefined} name={user.displayName || user.fullName} size="md" isVerified={user.isVerified} />
                    <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-orbi-primary text-white flex items-center justify-center ring-2 ring-surface-light dark:ring-surface-dark">
                      <ThumbsUp className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-body-sm font-semibold text-orbi-ink dark:text-[#F5F1EB] truncate group-hover:text-orbi-primary transition-colors flex items-center gap-1">
                      <span className="truncate">{user.displayName || user.fullName}</span>
                      <VerifiedBadge isVerified={user.isVerified} size="xs" />
                    </p>
                    {user.username && (
                      <p className="text-micro text-orbi-muted dark:text-[#9A9086] truncate">@{user.username}</p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
