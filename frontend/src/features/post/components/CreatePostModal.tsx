import React, { useState, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image, Globe, Users, Lock, X, Plus, UploadCloud } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { postApi } from '@/features/post/api/postApi';
import { PostVisibility } from '@/types';
import { toast } from 'sonner';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const { currentUser } = useAuthStore();
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>(PostVisibility.PUBLIC);
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const createPostMutation = useMutation({
    mutationFn: () =>
      postApi.createPost({
        content,
        visibility,
        mediaUrls,
      }),
    onSuccess: () => {
      toast.success('Đã đăng bài viết mới thành công!');
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['posts', 'trending-hashtags'] });
      setContent('');
      setMediaUrls([]);
      onClose();
    },
    onError: () => {
      toast.error('Có lỗi xảy ra khi tạo bài viết');
    },
  });

  const uploadFiles = async (files: FileList | File[]) => {
    const imageFiles = Array.from(files)
      .filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'))
      .slice(0, 5);
    if (imageFiles.length === 0) {
      toast.error('Vui lòng chọn tệp hình ảnh hoặc video hợp lệ');
      return;
    }

    setIsUploading(true);
    try {
      // Calls POST /api/v1/media/upload-multiple as required
      const uploadedUrls = await postApi.uploadMultipleMedia(imageFiles);
      setMediaUrls((prev) => [...prev, ...uploadedUrls]);
    } catch {
      toast.error('Không thể tải ảnh lên');
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await uploadFiles(files);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadFiles(e.dataTransfer.files);
    }
  };

  const handleAddSampleImage = () => {
    const samples = [
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=1000&q=80',
    ];
    const unused = samples.filter((s) => !mediaUrls.includes(s));
    if (unused.length > 0) {
      setMediaUrls((prev) => [...prev, unused[0]]);
    } else {
      setMediaUrls((prev) => [...prev, samples[mediaUrls.length % samples.length]]);
    }
  };

  const removeMedia = (index: number) => {
    setMediaUrls((prev) => prev.filter((_, i) => i !== index));
  };

  if (!currentUser) return null;

  const canSubmit = content.trim().length > 0 || mediaUrls.length > 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Tạo bài viết">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative p-4 space-y-4 transition-colors ${
          isDraggingOver ? 'bg-orbi-primary/5 ring-2 ring-inset ring-orbi-primary/60 rounded-b-2xl' : ''
        }`}
      >
        {isDraggingOver && (
          <div className="pointer-events-none absolute inset-3 z-20 rounded-2xl border-2 border-dashed border-orbi-primary bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-orbi-primary animate-fade-in">
            <UploadCloud className="w-8 h-8" />
            <p className="text-sm font-bold">Thả ảnh hoặc video vào đây để tải lên</p>
            <p className="text-xs text-orbi-muted dark:text-[#9A9086]">Hỗ trợ tối đa 5 tệp cùng lúc</p>
          </div>
        )}
        {/* Author info & Privacy Selector */}
        <div className="flex items-center gap-3">
          <Avatar src={currentUser.avatarUrl} name={currentUser.fullName} size="md" isVerified={currentUser.isVerified} />
          <div>
            <p className="font-semibold text-sm text-orbi-ink dark:text-[#F5F1EB]">
              {currentUser.fullName}
            </p>
            {/* Privacy Dropdown with uppercase Enums */}
            <div className="flex items-center gap-1.5 mt-0.5">
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as PostVisibility)}
                className="h-6 px-2.5 py-0.5 text-xs font-semibold rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark text-orbi-ink dark:text-[#E7E3D9] focus:ring-1 focus:ring-orbi-primary cursor-pointer"
              >
                <option value={PostVisibility.PUBLIC}>🌐 Công khai (PUBLIC)</option>
                <option value={PostVisibility.FRIENDS_ONLY}>👥 Bạn bè (FRIENDS_ONLY)</option>
                <option value={PostVisibility.PRIVATE}>🔒 Chỉ mình tôi (PRIVATE)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Text Input */}
        <textarea
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={`${currentUser.fullName} ơi, bạn đang nghĩ gì thế?`}
          className="w-full bg-transparent border-none resize-none focus:outline-hidden text-base text-orbi-ink dark:text-[#F5F1EB] placeholder-orbi-muted/70 dark:placeholder-[#8E847A]"
        />

        {/* Media Preview Box */}
        {mediaUrls.length > 0 && (
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-orbi-oat dark:bg-orbi-oat-dark max-h-56 overflow-y-auto">
            {mediaUrls.map((url, idx) => (
              <div key={idx} className="relative aspect-video rounded-xl overflow-hidden group border border-divider-light/60 dark:border-divider-dark">
                <img
                  src={url}
                  alt={`Preview ${idx}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeMedia(idx)}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-[#1F1B18]/75 text-white flex items-center justify-center hover:bg-[#1F1B18] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Add attachments toolbar */}
        <div className="p-3 rounded-2xl border border-divider-light dark:border-divider-dark bg-orbi-oat/40 dark:bg-orbi-oat-dark/40 flex items-center justify-between">
          <span className="text-xs font-semibold text-orbi-ink dark:text-[#E7E3D9]">
            Thêm vào bài viết của bạn
          </span>

          <div className="flex items-center gap-1.5">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              multiple
              accept="image/*"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              title="Tải ảnh từ máy"
              className="p-2 rounded-full hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-[#3C6753] dark:text-[#6EC299] transition-colors"
            >
              <Image className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={handleAddSampleImage}
              title="Thêm ảnh mẫu"
              className="px-3 py-1.5 rounded-full bg-surface-light dark:bg-surface-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark text-orbi-primary transition-colors flex items-center gap-1 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Ảnh mẫu
            </button>
          </div>
        </div>

        {/* Submit Button */}
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => createPostMutation.mutate()}
          disabled={!canSubmit || createPostMutation.isPending || isUploading}
          isLoading={createPostMutation.isPending || isUploading}
          loadingText={isUploading ? 'Đang tải tệp lên...' : 'Đang đăng bài...'}
          className="w-full"
        >
          Đăng
        </Button>
      </div>
    </Modal>
  );
};
