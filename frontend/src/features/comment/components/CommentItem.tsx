import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ThumbsUp, Trash2, CornerDownRight, Edit2, Check, X } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { CommentResponse } from '@/types';
import { formatRelativeTime, formatFullDateTime } from '@/lib/utils';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';

interface CommentItemProps {
  comment: CommentResponse;
  postId: string;
  onLikeToggle: (commentId: string, isLiked: boolean) => void;
  onDelete: (commentId: string) => void;
  onReplySubmit: (parentId: string, content: string) => void;
  onUpdate?: (commentId: string, content: string) => void;
}

export const CommentItem: React.FC<CommentItemProps> = ({
  comment,
  postId,
  onLikeToggle,
  onDelete,
  onReplySubmit,
  onUpdate,
}) => {
  const navigate = useNavigate();
  const { currentUser } = useAuthStore();
  const [isReplying, setIsReplying] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(comment.content || '');

  const commentAuthorId = comment.authorId || comment.userId || comment.author?.id;
  const isAuthor = Boolean(currentUser?.userId && currentUser.userId === commentAuthorId);
  const authorName = comment.author?.fullName || comment.author?.displayName || 'Người dùng';
  
  const isLikedProp = Boolean(comment.isLiked ?? comment.isLikedByMe ?? false);
  const [localIsLiked, setLocalIsLiked] = useState(isLikedProp);
  const [localLikesCount, setLocalLikesCount] = useState(comment.likesCount || 0);

  React.useEffect(() => {
    setLocalIsLiked(isLikedProp);
    setLocalLikesCount(comment.likesCount || 0);
  }, [isLikedProp, comment.likesCount]);

  React.useEffect(() => {
    setEditText(comment.content || '');
  }, [comment.content]);

  const handleLikeClick = () => {
    const nextState = !localIsLiked;
    setLocalIsLiked(nextState);
    setLocalLikesCount((prev) => (nextState ? prev + 1 : Math.max(0, prev - 1)));
    onLikeToggle(comment.id, localIsLiked);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    onReplySubmit(comment.id, replyText);
    setReplyText('');
    setIsReplying(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editText.trim() || editText === comment.content) {
      setIsEditing(false);
      return;
    }
    onUpdate?.(comment.id, editText.trim());
    setIsEditing(false);
  };

  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-start gap-2 group">
        <div
          onClick={() => navigate(`/profile/${comment.author?.username || commentAuthorId}`)}
          className="cursor-pointer shrink-0"
        >
          <Avatar src={comment.author?.avatarUrl} name={authorName} size="sm" />
        </div>

        <div className="flex-1">
          {/* Comment Bubble or Edit Form */}
          {isEditing ? (
            <form onSubmit={handleSaveEdit} className="space-y-1.5 max-w-md">
              <input
                type="text"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs border border-fb-primary focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
                autoFocus
              />
              <div className="flex items-center gap-1.5 text-micro">
                <button
                  type="submit"
                  disabled={!editText.trim()}
                  className="px-2 py-0.5 rounded bg-fb-primary text-white font-semibold hover:bg-fb-primary-hover flex items-center gap-1"
                >
                  <Check className="w-3 h-3" /> Lưu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditText(comment.content);
                    setIsEditing(false);
                  }}
                  className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold flex items-center gap-1"
                >
                  <X className="w-3 h-3" /> Hủy
                </button>
              </div>
            </form>
          ) : (
            <div className="inline-block px-3 py-2 rounded-2xl bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200">
              <span
                onClick={() => navigate(`/profile/${comment.author?.username || commentAuthorId}`)}
                className="font-semibold text-slate-900 dark:text-slate-100 block cursor-pointer hover:underline"
              >
                {authorName}
              </span>
              <p className="mt-0.5 whitespace-pre-wrap">{comment.content}</p>
            </div>
          )}

          {/* Action row */}
          <div className="flex items-center gap-3 mt-1 ml-2 text-caption text-slate-500 font-semibold">
            <button
              onClick={handleLikeClick}
              className={`hover:underline transition-colors ${
                localIsLiked ? 'text-fb-primary font-bold' : 'hover:text-slate-700 dark:hover:text-slate-300'
              }`}
            >
              Thích
            </button>
            <button
              onClick={() => setIsReplying(!isReplying)}
              className="hover:underline"
            >
              Phản hồi
            </button>
            <span
              title={formatFullDateTime(comment.createdAt)}
              className="font-normal text-slate-400 cursor-pointer hover:underline"
            >
              {formatRelativeTime(comment.createdAt)}
            </span>
            {comment.isEdited && (
              <span className="font-normal text-slate-400 text-micro">
                (Đã chỉnh sửa)
              </span>
            )}
            {localLikesCount > 0 && (
              <span className="flex items-center gap-0.5 text-fb-primary font-normal">
                <ThumbsUp className="w-2.5 h-2.5 fill-fb-primary" />
                {localLikesCount}
              </span>
            )}
            {isAuthor && !isEditing && (
              <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity ml-1">
                <button
                  onClick={() => setIsEditing(true)}
                  aria-label="Chỉnh sửa bình luận"
                  className="text-slate-400 hover:text-fb-primary transition-colors"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
                <button
                  onClick={() => onDelete(comment.id)}
                  aria-label="Xóa bình luận"
                  className="text-rose-500 hover:text-rose-600 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Reply input box */}
      {isReplying && (
        <form onSubmit={handleSendReply} className="flex items-center gap-2 ml-10 mt-1">
          <CornerDownRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <Avatar src={currentUser?.avatarUrl} name={currentUser?.fullName || 'User'} size="xs" />
          <input
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={`Trả lời ${comment.author?.fullName}...`}
            className="flex-1 h-7 px-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs border-none focus:ring-1 focus:ring-fb-primary"
            autoFocus
          />
          <button
            type="submit"
            disabled={!replyText.trim()}
            className="text-xs font-semibold text-fb-primary disabled:text-slate-400"
          >
            Gửi
          </button>
        </form>
      )}

      {/* Nested Replies (Level 2) */}
      {comment.replies && comment.replies.length > 0 && (
        <div className="ml-10 space-y-2 border-l-2 border-divider-light/60 dark:border-divider-dark pl-3 mt-2">
          {comment.replies.map((reply) => (
            <div key={reply.id} className="flex items-start gap-2 group">
              <div
                onClick={() => navigate(`/profile/${reply.author?.username || reply.authorId}`)}
                className="cursor-pointer shrink-0"
              >
                <Avatar src={reply.author?.avatarUrl} name={reply.author?.fullName || 'User'} size="xs" />
              </div>
              <div className="flex-1">
                <div className="inline-block px-3 py-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-200">
                  <span
                    onClick={() => navigate(`/profile/${reply.author?.username || reply.authorId}`)}
                    className="font-semibold text-slate-900 dark:text-slate-100 block cursor-pointer hover:underline"
                  >
                    {reply.author?.fullName}
                  </span>
                  <p className="mt-0.5">{reply.content}</p>
                </div>
                <div className="flex items-center gap-3 mt-0.5 ml-2 text-micro text-slate-500">
                  <span
                    title={formatFullDateTime(reply.createdAt)}
                    className="text-slate-400 cursor-pointer hover:underline"
                  >
                    {formatRelativeTime(reply.createdAt)}
                  </span>
                  {currentUser?.userId === reply.authorId && (
                    <button
                      onClick={() => onDelete(reply.id)}
                      className="opacity-0 group-hover:opacity-100 text-rose-500 hover:text-rose-600 transition-opacity"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
