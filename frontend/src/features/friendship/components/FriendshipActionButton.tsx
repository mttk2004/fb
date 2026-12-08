import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  UserPlus, 
  UserCheck, 
  UserMinus, 
  UserX, 
  Ban, 
  Unlock, 
  Lock,
  ChevronDown, 
  Loader2, 
  MoreHorizontal,
  Check,
  Clock
} from 'lucide-react';
import { friendApi } from '@/features/friendship/api/friendApi';
import { FriendshipStatus } from '@/types';
import { Modal } from '@/components/ui/Modal';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { toast } from 'sonner';

interface FriendshipActionButtonProps {
  targetUserId: string;
  targetUserName?: string;
  className?: string;
  isTargetActive?: boolean;
}

export const FriendshipActionButton: React.FC<FriendshipActionButtonProps> = ({
  targetUserId,
  targetUserName = 'người dùng này',
  className = '',
  isTargetActive = true,
}) => {
  if (isTargetActive === false) {
    return (
      <button
        disabled
        className={`px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 font-semibold text-xs flex items-center gap-1.5 cursor-not-allowed opacity-60 border border-slate-200 dark:border-slate-700 ${className}`}
        title="Tài khoản này đã bị khóa"
      >
        <Lock className="w-3.5 h-3.5" />
        <span>Tài khoản bị khóa</span>
      </button>
    );
  }
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, currentUser } = useAuthStore();
  const isAdmin = currentUser?.role === 'ROLE_ADMIN';
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    type: 'unfriend' | 'block' | 'cancelRequest' | null;
    title: string;
    description: string;
  }>({
    type: null,
    title: '',
    description: '',
  });

  // Query quan hệ hiện tại (chỉ chạy khi user thường đã đăng nhập, không áp dụng cho Admin)
  const { data: status, isLoading } = useQuery({
    queryKey: ['friendship-status', targetUserId],
    queryFn: () => friendApi.getStatus(targetUserId),
    enabled: Boolean(targetUserId && isAuthenticated && !isAdmin),
  });

  const invalidateFriendData = () => {
    queryClient.invalidateQueries({ queryKey: ['friendship-status', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['friends', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['friends-count', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['mutual-friends', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['mutual-count', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['posts', 'user', targetUserId] });
    queryClient.invalidateQueries({ queryKey: ['posts', 'feed'] });
  };

  // Các mutations
  const sendRequestMutation = useMutation({
    mutationFn: () => friendApi.sendRequest(targetUserId),
    onSuccess: () => {
      toast.success(`Đã gửi lời mời kết bạn đến ${targetUserName}`);
      invalidateFriendData();
    },
    onError: () => toast.error('Không thể gửi lời mời kết bạn'),
  });

  const acceptRequestMutation = useMutation({
    mutationFn: () => friendApi.acceptRequest(targetUserId),
    onSuccess: () => {
      toast.success(`Đã chấp nhận lời mời kết bạn của ${targetUserName}`);
      invalidateFriendData();
    },
    onError: () => toast.error('Không thể chấp nhận lời mời kết bạn'),
  });

  const rejectRequestMutation = useMutation({
    mutationFn: () => friendApi.rejectRequest(targetUserId),
    onSuccess: () => {
      toast.success(`Đã từ chối lời mời kết bạn`);
      invalidateFriendData();
    },
    onError: () => toast.error('Không thể từ chối lời mời kết bạn'),
  });

  const cancelRequestMutation = useMutation({
    mutationFn: () => friendApi.cancelRequest(targetUserId),
    onSuccess: () => {
      toast.success(`Đã hủy lời mời kết bạn`);
      invalidateFriendData();
      setConfirmModal({ type: null, title: '', description: '' });
    },
    onError: () => toast.error('Không thể hủy lời mời kết bạn'),
  });

  const unfriendMutation = useMutation({
    mutationFn: () => friendApi.unfriend(targetUserId),
    onSuccess: () => {
      toast.success(`Đã hủy kết bạn với ${targetUserName}`);
      invalidateFriendData();
      setConfirmModal({ type: null, title: '', description: '' });
    },
    onError: () => toast.error('Không thể hủy kết bạn'),
  });

  const blockMutation = useMutation({
    mutationFn: () => friendApi.blockUser(targetUserId),
    onSuccess: () => {
      toast.success(`Đã chặn ${targetUserName}`);
      // Đồng bộ ngay lập tức trạng thái chặn vào cache
      queryClient.setQueryData(['friendship-status', targetUserId], FriendshipStatus.BLOCKED_BY_ME);
      // Xoá và reset cache bài viết của user bị chặn ngay tức thì
      queryClient.setQueryData(['posts', 'user', targetUserId], { content: [], totalElements: 0, totalPages: 0, last: true });
      queryClient.removeQueries({ queryKey: ['posts', 'user', targetUserId] });
      queryClient.removeQueries({ queryKey: ['friends', targetUserId] });
      queryClient.removeQueries({ queryKey: ['friends-count', targetUserId] });
      queryClient.removeQueries({ queryKey: ['mutual-friends', targetUserId] });
      queryClient.removeQueries({ queryKey: ['mutual-count', targetUserId] });
      invalidateFriendData();
      setConfirmModal({ type: null, title: '', description: '' });
    },
    onError: () => toast.error('Không thể chặn người dùng'),
  });

  const unblockMutation = useMutation({
    mutationFn: () => friendApi.unblockUser(targetUserId),
    onSuccess: () => {
      toast.success(`Đã bỏ chặn ${targetUserName}`);
      queryClient.setQueryData(['friendship-status', targetUserId], FriendshipStatus.NONE);
      invalidateFriendData();
    },
    onError: () => toast.error('Không thể bỏ chặn người dùng'),
  });

  const isPendingAction =
    sendRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    rejectRequestMutation.isPending ||
    cancelRequestMutation.isPending ||
    unfriendMutation.isPending ||
    blockMutation.isPending ||
    unblockMutation.isPending;

  // Quản trị viên hoạt động ở chế độ chỉ đọc: không gửi lời mời kết bạn, hủy bạn hay chặn người dùng
  if (isAdmin) {
    return null;
  }

  // Khách vãng lai chưa đăng nhập: Hiển thị nút "Thêm bạn bè" dẫn sang trang Login
  if (!isAuthenticated) {
    return (
      <button
        type="button"
        onClick={() => navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)}
        className={`px-4 py-2 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer ${className}`}
        title="Đăng nhập để kết bạn"
      >
        <UserPlus className="w-3.5 h-3.5" />
        <span>Thêm bạn bè</span>
      </button>
    );
  }

  if (isLoading) {
    return (
      <div className={`flex items-center gap-2 px-3.5 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark text-orbi-muted text-xs ${className}`}>
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Đang kiểm tra...</span>
      </div>
    );
  }

  // 1. Trạng thái đã là bạn bè (FRIENDS hoặc ACCEPTED)
  if (status === FriendshipStatus.FRIENDS || status === FriendshipStatus.ACCEPTED) {
    return (
      <div className={`relative inline-block ${className}`}>
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          disabled={isPendingAction}
          className="px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {isPendingAction ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <UserCheck className="w-3.5 h-3.5 text-[#3C6753] dark:text-[#6EC299]" />
          )}
          <span>Bạn bè</span>
          <ChevronDown className="w-3.5 h-3.5 text-orbi-muted ml-0.5" />
        </button>

        {isDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setIsDropdownOpen(false)}
            />
            <div className="absolute right-0 mt-1.5 w-52 bg-surface-light dark:bg-surface-dark rounded-2xl shadow-popover border border-divider-light dark:border-divider-dark p-1.5 z-30 animate-scale-in text-xs">
              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  setConfirmModal({
                    type: 'unfriend',
                    title: `Hủy kết bạn với ${targetUserName}?`,
                    description: `Bạn có chắc chắn muốn hủy kết bạn với ${targetUserName}? Hai người sẽ không còn nhìn thấy bài viết riêng tư dành cho bạn bè của nhau.`,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 flex items-center gap-2 text-[#93000A] dark:text-rose-300 font-semibold transition-colors cursor-pointer"
              >
                <UserMinus className="w-4 h-4" />
                <span>Hủy kết bạn</span>
              </button>

              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  setConfirmModal({
                    type: 'block',
                    title: `Chặn ${targetUserName}?`,
                    description: `${targetUserName} sẽ không thể xem bài viết của bạn, không thể tìm thấy trang cá nhân hoặc gửi lời mời kết bạn cho bạn nữa.`,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl text-left hover:bg-orbi-oat dark:hover:bg-orbi-oat-dark flex items-center gap-2 text-orbi-ink dark:text-[#E7E3D9] transition-colors cursor-pointer"
              >
                <Ban className="w-4 h-4 text-orbi-muted" />
                <span>Chặn người dùng</span>
              </button>
            </div>
          </>
        )}

        {/* Modal xác nhận */}
        <ConfirmActionModal
          isOpen={Boolean(confirmModal.type)}
          onClose={() => setConfirmModal({ type: null, title: '', description: '' })}
          onConfirm={() => {
            if (confirmModal.type === 'unfriend') unfriendMutation.mutate();
            if (confirmModal.type === 'block') blockMutation.mutate();
          }}
          isLoading={isPendingAction}
          title={confirmModal.title}
          description={confirmModal.description}
          confirmText={confirmModal.type === 'unfriend' ? 'Hủy kết bạn' : 'Chặn'}
          isDanger
        />
      </div>
    );
  }

  // 2. Trạng thái đã gửi lời mời kết bạn (PENDING_SENT)
  if (status === FriendshipStatus.PENDING_SENT) {
    return (
      <div className={`relative inline-block ${className}`}>
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          disabled={isPendingAction}
          className="px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#F5F1EB] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {isPendingAction ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Clock className="w-3.5 h-3.5 text-orbi-primary" />
          )}
          <span>Đã gửi lời mời</span>
          <ChevronDown className="w-3.5 h-3.5 text-orbi-muted ml-0.5" />
        </button>

        {isDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setIsDropdownOpen(false)}
            />
            <div className="absolute right-0 mt-1.5 w-48 bg-surface-light dark:bg-surface-dark rounded-2xl shadow-popover border border-divider-light dark:border-divider-dark p-1.5 z-30 animate-scale-in text-xs">
              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  cancelRequestMutation.mutate();
                }}
                className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 flex items-center gap-2 text-[#93000A] dark:text-rose-300 font-semibold transition-colors cursor-pointer"
              >
                <UserX className="w-4 h-4" />
                <span>Hủy lời mời</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // 3. Trạng thái nhận được lời mời kết bạn (PENDING_RECEIVED)
  if (status === FriendshipStatus.PENDING_RECEIVED) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <button
          onClick={() => acceptRequestMutation.mutate()}
          disabled={isPendingAction}
          className="px-4 py-2 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
        >
          {acceptRequestMutation.isPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Check className="w-3.5 h-3.5" />
          )}
          <span>Chấp nhận</span>
        </button>

        <button
          onClick={() => rejectRequestMutation.mutate()}
          disabled={isPendingAction}
          className="px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {rejectRequestMutation.isPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <UserX className="w-3.5 h-3.5" />
          )}
          <span>Từ chối</span>
        </button>
      </div>
    );
  }

  // 4. Trạng thái đã chặn đối phương (BLOCKED_BY_ME hoặc BLOCKED_MUTUAL)
  if (
    status === FriendshipStatus.BLOCKED_BY_ME ||
    status === FriendshipStatus.BLOCKED ||
    status === FriendshipStatus.BLOCKED_MUTUAL
  ) {
    return (
      <div className={`inline-block ${className}`}>
        <button
          onClick={() => unblockMutation.mutate()}
          disabled={isPendingAction}
          className="px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {unblockMutation.isPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Unlock className="w-3.5 h-3.5 text-orbi-primary" />
          )}
          <span>Bỏ chặn</span>
        </button>
      </div>
    );
  }

  // 5. Trạng thái bị chặn (BLOCKED_BY_TARGET)
  if (status === FriendshipStatus.BLOCKED_BY_TARGET) {
    return null;
  }

  // 6. Trạng thái chưa kết bạn (NONE)
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <button
        onClick={() => sendRequestMutation.mutate()}
        disabled={isPendingAction}
        className="px-4 py-2 rounded-full bg-orbi-primary hover:bg-orbi-primary-hover text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
      >
        {sendRequestMutation.isPending ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <UserPlus className="w-3.5 h-3.5" />
        )}
        <span>Thêm bạn bè</span>
      </button>

      <div className="relative">
        <button
          onClick={() => setIsDropdownOpen(!isDropdownOpen)}
          className="p-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark hover:bg-orbi-oat-hover dark:hover:bg-orbi-oat-dark-hover text-orbi-ink dark:text-[#E7E3D9] transition-colors cursor-pointer"
          title="Tùy chọn khác"
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>

        {isDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setIsDropdownOpen(false)}
            />
            <div className="absolute right-0 mt-1.5 w-44 bg-surface-light dark:bg-surface-dark rounded-2xl shadow-popover border border-divider-light dark:border-divider-dark p-1.5 z-30 text-xs">
              <button
                onClick={() => {
                  setIsDropdownOpen(false);
                  setConfirmModal({
                    type: 'block',
                    title: `Chặn ${targetUserName}?`,
                    description: `Họ sẽ không thể gửi tin nhắn hoặc xem trang cá nhân của bạn.`,
                  });
                }}
                className="w-full px-3 py-2 rounded-xl text-left hover:bg-[#FFDAD6]/60 dark:hover:bg-rose-950/30 flex items-center gap-2 text-[#93000A] dark:text-rose-300 font-semibold transition-colors cursor-pointer"
              >
                <Ban className="w-4 h-4" />
                <span>Chặn người dùng</span>
              </button>
            </div>
          </>
        )}
      </div>

      <ConfirmActionModal
        isOpen={Boolean(confirmModal.type)}
        onClose={() => setConfirmModal({ type: null, title: '', description: '' })}
        onConfirm={() => {
          if (confirmModal.type === 'block') blockMutation.mutate();
        }}
        isLoading={isPendingAction}
        title={confirmModal.title}
        description={confirmModal.description}
        confirmText="Chặn"
        isDanger
      />
    </div>
  );
};

// Component Modal xác nhận dùng chung
interface ConfirmActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isLoading: boolean;
  title: string;
  description: string;
  confirmText: string;
  isDanger?: boolean;
}

const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isLoading,
  title,
  description,
  confirmText,
  isDanger = false,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="p-4 space-y-4 text-xs">
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 rounded-full bg-orbi-oat dark:bg-orbi-oat-dark border border-divider-light dark:border-divider-dark text-orbi-ink dark:text-[#E7E3D9] font-semibold transition-colors"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className={`px-4 py-2 rounded-full text-white font-semibold flex items-center gap-1.5 transition-colors shadow-xs ${
              isDanger
                ? 'bg-[#93000A] hover:bg-[#7A0008]'
                : 'bg-orbi-primary hover:bg-orbi-primary-hover'
            }`}
          >
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{confirmText}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};
