import React, { useState } from 'react';
import { Image, Smile, Video } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { CreatePostModal } from '@/features/post/components/CreatePostModal';

export const PostComposer: React.FC = () => {
  const { currentUser } = useAuthStore();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!currentUser) return null;

  return (
    <>
      <div className="bg-surface-light dark:bg-surface-dark rounded-xl shadow-card border border-divider-light/60 dark:border-divider-dark p-3.5 space-y-3">
        {/* Top input bar */}
        <div className="flex items-center gap-2.5">
          <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="md" />
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 text-left px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 text-xs sm:text-sm text-slate-500 transition-colors"
          >
            {currentUser.fullName} ơi, bạn đang nghĩ gì thế?
          </button>
        </div>

        <div className="h-px bg-divider-light/40 dark:bg-divider-dark" />

        {/* Quick action buttons */}
        <div className="flex items-center justify-between px-2">
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors"
          >
            <Video className="w-5 h-5 text-rose-500" />
            <span className="hidden sm:inline">Video trực tiếp</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors"
          >
            <Image className="w-5 h-5 text-emerald-500" />
            <span>Ảnh/video</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 flex items-center justify-center gap-2 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold transition-colors"
          >
            <Smile className="w-5 h-5 text-amber-500" />
            <span className="hidden sm:inline">Cảm xúc/hoạt động</span>
          </button>
        </div>
      </div>

      <CreatePostModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};
