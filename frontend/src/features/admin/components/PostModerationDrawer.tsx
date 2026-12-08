import React, { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Trash2,
  AlertTriangle,
  MessageSquare,
  ExternalLink,
  Calendar,
  CornerDownRight,
  Send,
  Eye,
  Check,
} from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { CommentResponse, PostResponse } from '@/types';

interface PostModerationDrawerProps {
  post: PostResponse | null;
  comments: CommentResponse[];
  isLoadingComments: boolean;
  isDeletePostPending: boolean;
  isDeleteCommentPending: boolean;
  isWarnPending: boolean;
  onClose: () => void;
  onDeletePost: (postId: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onSendWarning: (userId: string, reason: string) => void;
}

const PRESET_WARNINGS = [
  'Spam hoặc quảng cáo không phép',
  'Ngôn từ thù địch, xúc phạm thành viên khác',
  'Đăng tải hình ảnh / video không phù hợp',
  'Giả mạo danh tính người khác',
];

export const PostModerationDrawer: React.FC<PostModerationDrawerProps> = ({
  post,
  comments,
  isLoadingComments,
  isDeletePostPending,
  isDeleteCommentPending,
  isWarnPending,
  onClose,
  onDeletePost,
  onDeleteComment,
  onSendWarning,
}) => {
  // Inline Warning state (targets authorId, username, context)
  const [activeWarningTarget, setActiveWarningTarget] = useState<{
    userId: string;
    username: string;
    fullName: string;
    contextId: string; // 'post' or commentId
  } | null>(null);
  const [warningReason, setWarningReason] = useState('');

  // 2-step confirmation states (no browser window.confirm!)
  const [confirmingDeletePost, setConfirmingDeletePost] = useState(false);
  const [confirmingDeleteCommentId, setConfirmingDeleteCommentId] = useState<string | null>(null);

  useEffect(() => {
    setActiveWarningTarget(null);
    setWarningReason('');
    setConfirmingDeletePost(false);
    setConfirmingDeleteCommentId(null);
  }, [post?.id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!post) return null;

  const author = post.author;
  const postAuthorUserId = author?.userId || author?.id || post.authorId || post.userId || '';

  const totalCommentsCount = comments.reduce(
    (acc, c) => acc + 1 + (c.replies?.length || 0),
    0
  );

  const handleTriggerWarn = (target: {
    userId: string;
    username: string;
    fullName: string;
    contextId: string;
  }) => {
    if (activeWarningTarget?.contextId === target.contextId) {
      setActiveWarningTarget(null);
      setWarningReason('');
    } else {
      setActiveWarningTarget(target);
      setWarningReason('');
    }
  };

  const handleSubmitInlineWarning = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWarningTarget || !warningReason.trim()) return;
    onSendWarning(activeWarningTarget.userId, warningReason.trim());
    setActiveWarningTarget(null);
    setWarningReason('');
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden animate-fade-in">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-[#1F1B18]/45 backdrop-blur-xs transition-opacity cursor-pointer"
      />

      {/* Slide-over Sheet */}
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-6 sm:pl-10">
        <div className="w-screen max-w-2xl bg-surface-light dark:bg-surface-dark border-l border-divider-light dark:border-divider-dark shadow-modal flex flex-col animate-slide-in-right">
          {/* Header */}
          <div className="px-6 py-4 border-b border-divider-light dark:border-divider-dark flex items-center justify-between bg-orbi-oat/50 dark:bg-orbi-oat-dark/50">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-orbi-primary/12 text-orbi-primary flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-sm font-bold text-orbi-ink dark:text-[#F5F1EB] leading-tight">
                  Chi tiết Bài viết &amp; Kiểm duyệt Bình luận
                </h3>
                <p className="font-mono text-[11px] text-orbi-muted dark:text-[#9A9086]">
                  ID: {post.id.slice(0, 8)}... · {new Date(post.createdAt).toLocaleDateString('vi-VN')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {confirmingDeletePost ? (
                <div className="flex items-center gap-1.5 animate-scale-in">
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={isDeletePostPending}
                    onClick={() => {
                      onDeletePost(post.id);
                      setConfirmingDeletePost(false);
                    }}
                    className="text-xs h-7 px-2.5"
                  >
                    Xác nhận xóa?
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmingDeletePost(false)}
                    className="text-xs h-7 px-2"
                  >
                    Hủy
                  </Button>
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmingDeletePost(true)}
                  className="text-xs h-7 px-2.5 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/80 hover:bg-rose-50 dark:hover:bg-rose-950/30 gap-1.5"
                  title="Xóa bài viết vi phạm"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Xóa bài
                </Button>
              )}

              <button
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Post Author & Body Section */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar
                    src={author?.avatarUrl || undefined}
                    name={author?.displayName || 'Tác giả'}
                    size="md"
                    className="w-10 h-10 rounded-full shrink-0 ring-2 ring-slate-100 dark:ring-slate-800"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 text-sm">
                      {author?.displayName || author?.fullName || 'Người dùng'}
                      {author?.isVerified && <VerifiedBadge size="sm" />}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-2">
                      <span>@{author?.username || 'user'}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(post.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Author Quick Warn Action */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    handleTriggerWarn({
                      userId: postAuthorUserId,
                      username: author?.username || 'user',
                      fullName: author?.displayName || author?.fullName || 'Tác giả',
                      contextId: 'post',
                    })
                  }
                  className={`text-xs h-7 px-2.5 gap-1.5 ${
                    activeWarningTarget?.contextId === 'post'
                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300'
                      : 'text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800/80 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                  title="Cảnh báo tác giả bài viết"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Cảnh báo tác giả
                </Button>
              </div>

              {/* INLINE WARNING COMPOSER FOR POST AUTHOR */}
              {activeWarningTarget?.contextId === 'post' && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/60 dark:bg-amber-950/30 p-3.5 space-y-2.5 animate-scale-in">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    Cảnh báo tác giả @{author?.username}
                  </div>
                  <form onSubmit={handleSubmitInlineWarning} className="space-y-2.5">
                    <textarea
                      rows={2}
                      required
                      value={warningReason}
                      onChange={(e) => setWarningReason(e.target.value)}
                      placeholder="Nhập lý do cảnh báo vi phạm..."
                      className="w-full text-xs p-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                    />
                    <div className="flex flex-wrap gap-1">
                      {PRESET_WARNINGS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setWarningReason(p)}
                          className="text-[10px] px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-amber-200 text-slate-700 dark:text-slate-300 hover:bg-amber-100/60 transition-colors cursor-pointer"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveWarningTarget(null)}
                        className="text-xs h-6 px-2"
                      >
                        Hủy
                      </Button>
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={isWarnPending || !warningReason.trim()}
                        className="text-xs h-6 px-2.5 bg-amber-600 hover:bg-amber-700 border-none text-white gap-1"
                      >
                        <Send className="w-2.5 h-2.5" />
                        Gửi cảnh báo
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {/* Post Content */}
              <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                {post.content || <span className="italic text-slate-400">(Bài viết không có nội dung văn bản)</span>}
              </p>

              {/* Post Media Grid */}
              {post.mediaUrls && post.mediaUrls.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                  {post.mediaUrls.map((url, idx) => (
                    <a
                      key={idx}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="block relative rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700 aspect-video group cursor-pointer"
                    >
                      <img
                        src={url}
                        alt={`Media ${idx + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <ExternalLink className="w-4 h-4" />
                      </div>
                    </a>
                  ))}
                </div>
              )}

              {/* Post Meta Counters */}
              <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-200/50 dark:border-slate-800">
                <span>{post.likesCount || 0} lượt thích</span>
                <span>•</span>
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  {totalCommentsCount} bình luận
                </span>
                <span>•</span>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-mono">
                  {post.visibility}
                </span>
              </div>
            </div>

            {/* Comments Thread Section */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5 text-indigo-500" />
                  Danh sách Bình luận & Phản hồi ({totalCommentsCount})
                </h4>
              </div>

              {isLoadingComments ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Đang tải danh sách bình luận...
                </div>
              ) : comments.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  Chưa có bình luận nào trên bài viết này.
                </div>
              ) : (
                <div className="space-y-3">
                  {comments.map((cmt) => {
                    const cmtAuthorUserId =
                      cmt.author?.userId || cmt.author?.id || cmt.authorId || cmt.userId || '';
                    const isConfirmingDeleteCmt = confirmingDeleteCommentId === cmt.id;
                    const isWarningThisCmt = activeWarningTarget?.contextId === cmt.id;

                    return (
                      <div key={cmt.id} className="space-y-2">
                        {/* Parent Comment Card */}
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              <Avatar
                                src={cmt.author?.avatarUrl || undefined}
                                name={cmt.author?.displayName || 'Người dùng'}
                                size="sm"
                                className="w-8 h-8 rounded-full shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {cmt.author?.displayName || cmt.author?.fullName || 'Người dùng'}
                                  </span>
                                  {cmt.author?.isVerified && <VerifiedBadge size="sm" />}
                                  <span className="text-[11px] text-slate-400">@{cmt.author?.username}</span>
                                  <span className="text-slate-300 dark:text-slate-700">•</span>
                                  <span className="text-[10px] text-slate-400">
                                    {new Date(cmt.createdAt).toLocaleString('vi-VN')}
                                  </span>
                                  {cmt.replies && cmt.replies.length > 0 && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-semibold border border-indigo-200 dark:border-indigo-800">
                                      {cmt.replies.length} phản hồi
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-800 dark:text-slate-200 mt-1 whitespace-pre-wrap leading-relaxed">
                                  {cmt.content}
                                </p>
                              </div>
                            </div>

                            {/* Comment Actions */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() =>
                                  handleTriggerWarn({
                                    userId: cmtAuthorUserId,
                                    username: cmt.author?.username || 'user',
                                    fullName: cmt.author?.displayName || cmt.author?.fullName || 'Người dùng',
                                    contextId: cmt.id,
                                  })
                                }
                                title="Cảnh báo người bình luận"
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isWarningThisCmt
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                    : 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                }`}
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </button>

                              {isConfirmingDeleteCmt ? (
                                <div className="flex items-center gap-1 animate-scale-in">
                                  <button
                                    onClick={() => {
                                      onDeleteComment(post.id, cmt.id);
                                      setConfirmingDeleteCommentId(null);
                                    }}
                                    disabled={isDeleteCommentPending}
                                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white cursor-pointer"
                                  >
                                    Xóa?
                                  </button>
                                  <button
                                    onClick={() => setConfirmingDeleteCommentId(null)}
                                    className="p-1 text-slate-400 hover:text-slate-600 text-[10px] cursor-pointer"
                                  >
                                    Hủy
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmingDeleteCommentId(cmt.id)}
                                  title="Xóa bình luận"
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* INLINE WARNING COMPOSER UNDER COMMENT */}
                          {isWarningThisCmt && (
                            <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2 animate-scale-in">
                              <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                Cảnh báo vi phạm tới @{cmt.author?.username}
                              </div>
                              <form onSubmit={handleSubmitInlineWarning} className="space-y-2">
                                <textarea
                                  rows={2}
                                  required
                                  value={warningReason}
                                  onChange={(e) => setWarningReason(e.target.value)}
                                  placeholder="Nhập lý do cảnh báo..."
                                  className="w-full text-xs p-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                                />
                                <div className="flex flex-wrap gap-1">
                                  {PRESET_WARNINGS.map((p) => (
                                    <button
                                      key={p}
                                      type="button"
                                      onClick={() => setWarningReason(p)}
                                      className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-200 text-slate-700 dark:text-slate-300 hover:bg-amber-100 transition-colors cursor-pointer"
                                    >
                                      {p}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex justify-end gap-1.5">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setActiveWarningTarget(null)}
                                    className="text-xs h-6 px-2"
                                  >
                                    Hủy
                                  </Button>
                                  <Button
                                    type="submit"
                                    variant="primary"
                                    size="sm"
                                    disabled={isWarnPending || !warningReason.trim()}
                                    className="text-xs h-6 px-2.5 bg-amber-600 hover:bg-amber-700 border-none text-white gap-1"
                                  >
                                    <Send className="w-2.5 h-2.5" />
                                    Gửi
                                  </Button>
                                </div>
                              </form>
                            </div>
                          )}
                        </div>

                        {/* Threaded Child Replies */}
                        {cmt.replies && cmt.replies.length > 0 && (
                          <div className="ml-5 sm:ml-7 pl-3 border-l-2 border-indigo-200/80 dark:border-indigo-900/60 space-y-2">
                            {cmt.replies.map((reply) => {
                              const replyAuthorUserId =
                                reply.author?.userId || reply.author?.id || reply.authorId || reply.userId || '';
                              const isConfirmingDeleteReply = confirmingDeleteCommentId === reply.id;
                              const isWarningThisReply = activeWarningTarget?.contextId === reply.id;

                              return (
                                <div
                                  key={reply.id}
                                  className="p-3 rounded-xl bg-slate-100/60 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 space-y-2"
                                >
                                  <div className="flex items-start justify-between gap-2.5">
                                    <div className="flex items-start gap-2 flex-1 min-w-0">
                                      <CornerDownRight className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-1" />
                                      <Avatar
                                        src={reply.author?.avatarUrl || undefined}
                                        name={reply.author?.displayName || 'Người dùng'}
                                        size="sm"
                                        className="w-7 h-7 rounded-full shrink-0"
                                      />
                                      <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                            {reply.author?.displayName || reply.author?.fullName || 'Người dùng'}
                                          </span>
                                          {reply.author?.isVerified && <VerifiedBadge size="sm" />}
                                          <span className="text-[11px] text-slate-400">@{reply.author?.username}</span>
                                          <span className="text-slate-300 dark:text-slate-700">•</span>
                                          <span className="text-[10px] text-slate-400">
                                            {new Date(reply.createdAt).toLocaleString('vi-VN')}
                                          </span>
                                        </div>
                                        <p className="text-xs text-slate-800 dark:text-slate-200 mt-0.5 whitespace-pre-wrap leading-relaxed">
                                          {reply.content}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Reply Actions */}
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        onClick={() =>
                                          handleTriggerWarn({
                                            userId: replyAuthorUserId,
                                            username: reply.author?.username || 'user',
                                            fullName: reply.author?.displayName || reply.author?.fullName || 'Người dùng',
                                            contextId: reply.id,
                                          })
                                        }
                                        title="Cảnh báo phản hồi vi phạm"
                                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                          isWarningThisReply
                                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                            : 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                        }`}
                                      >
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                      </button>

                                      {isConfirmingDeleteReply ? (
                                        <div className="flex items-center gap-1 animate-scale-in">
                                          <button
                                            onClick={() => {
                                              onDeleteComment(post.id, reply.id);
                                              setConfirmingDeleteCommentId(null);
                                            }}
                                            disabled={isDeleteCommentPending}
                                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white cursor-pointer"
                                          >
                                            Xóa?
                                          </button>
                                          <button
                                            onClick={() => setConfirmingDeleteCommentId(null)}
                                            className="p-1 text-slate-400 hover:text-slate-600 text-[10px] cursor-pointer"
                                          >
                                            Hủy
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          onClick={() => setConfirmingDeleteCommentId(reply.id)}
                                          title="Xóa phản hồi"
                                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {/* INLINE WARNING COMPOSER UNDER REPLY */}
                                  {isWarningThisReply && (
                                    <div className="rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 p-2.5 space-y-2 animate-scale-in">
                                      <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                                        Cảnh báo @{reply.author?.username}
                                      </div>
                                      <form onSubmit={handleSubmitInlineWarning} className="space-y-2">
                                        <textarea
                                          rows={2}
                                          required
                                          value={warningReason}
                                          onChange={(e) => setWarningReason(e.target.value)}
                                          placeholder="Nhập lý do cảnh báo..."
                                          className="w-full text-xs p-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"
                                        />
                                        <div className="flex flex-wrap gap-1">
                                          {PRESET_WARNINGS.map((p) => (
                                            <button
                                              key={p}
                                              type="button"
                                              onClick={() => setWarningReason(p)}
                                              className="text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-200 text-slate-700 dark:text-slate-300 hover:bg-amber-100 transition-colors cursor-pointer"
                                            >
                                              {p}
                                            </button>
                                          ))}
                                        </div>
                                        <div className="flex justify-end gap-1.5">
                                          <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setActiveWarningTarget(null)}
                                            className="text-xs h-6 px-2"
                                          >
                                            Hủy
                                          </Button>
                                          <Button
                                            type="submit"
                                            variant="primary"
                                            size="sm"
                                            disabled={isWarnPending || !warningReason.trim()}
                                            className="text-xs h-6 px-2.5 bg-amber-600 hover:bg-amber-700 border-none text-white gap-1"
                                          >
                                            <Send className="w-2.5 h-2.5" />
                                            Gửi
                                          </Button>
                                        </div>
                                      </form>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Drawer Footer */}
          <div className="p-4 border-t border-divider-light dark:border-divider-dark bg-orbi-oat/50 dark:bg-orbi-oat-dark/50 flex justify-end">
            <Button variant="outline" size="sm" onClick={onClose} className="text-xs">
              Đóng panel
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
