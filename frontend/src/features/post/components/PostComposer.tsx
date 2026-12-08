import React, { useState } from 'react';
import { Image, Globe } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { CreatePostModal } from '@/features/post/components/CreatePostModal';

export const PostComposer: React.FC = () => {
  const { currentUser } = useAuthStore();
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!currentUser) return null;

  return (
    <>
      <div className="bg-surface-light dark:bg-surface-dark rounded-2xl shadow-card border border-divider-light dark:border-divider-dark p-4 space-y-3.5">
        {/* Top input bar */}
        <div className="flex items-center gap-3">
          <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="md" isVerified={currentUser.isVerified} />
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex-1 text-left px-4 py-2.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-xs sm:text-sm text-orbi-muted dark:text-[#9A9086] transition-colors cursor-pointer"
          >
            {currentUser.fullName} ơi, chia sẻ ghi chú, ảnh hoặc cập nhật mới...
          </button>
        </div>

        {/* Bottom pill bar */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Image className="w-4 h-4 text-[#3C6753] dark:text-[#6EC299]" />
              <span>Ảnh / Video</span>
            </button>

            <button
              onClick={() => setIsModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-muted dark:text-[#B5ABA1] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Công khai</span>
            </button>
          </div>

          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-1.5 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white text-xs font-semibold transition-colors shadow-xs cursor-pointer"
          >
            Đăng bài
          </button>
        </div>
      </div>

      <CreatePostModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
};
