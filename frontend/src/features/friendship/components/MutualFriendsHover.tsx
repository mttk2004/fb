import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { friendApi } from '@/features/friendship/api/friendApi';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { Loader2, Users } from 'lucide-react';
import { FriendProfileItem } from '@/types';

interface MutualFriendsHoverProps {
  targetUserId: string;
  targetUsername?: string;
  initialCount?: number;
  className?: string;
  placement?: 'top' | 'bottom';
  onNavigate?: () => void;
}

export const MutualFriendsHover: React.FC<MutualFriendsHoverProps> = ({
  targetUserId,
  targetUsername,
  initialCount,
  className = '',
  placement = 'bottom',
  onNavigate,
}) => {
  const navigate = useNavigate();
  const [isHovered, setIsHovered] = useState(false);

  // 1. Lấy số lượng bạn chung (nếu initialCount không được truyền)
  const { data: fetchedCount } = useQuery({
    queryKey: ['mutual-count', targetUserId],
    queryFn: () => friendApi.countMutualFriends(targetUserId),
    enabled: initialCount === undefined && Boolean(targetUserId),
    staleTime: 60 * 1000,
  });

  const count =
    initialCount !== undefined && initialCount !== null
      ? initialCount
      : (fetchedCount ?? 0);

  // 2. Tải danh sách bạn chung khi hover chuột
  const { data: mutualData, isLoading } = useQuery({
    queryKey: ['mutual-friends-hover', targetUserId],
    queryFn: () => friendApi.getMutualFriends(targetUserId, 0, 5),
    enabled: Boolean(targetUserId) && isHovered && count > 0,
    staleTime: 60 * 1000,
  });

  if (count <= 0) {
    return null;
  }

  const mutualList: FriendProfileItem[] = mutualData?.content || [];

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onNavigate) {
      onNavigate();
    } else {
      navigate(`/profile/${targetUsername || targetUserId}`);
    }
  };

  return (
    <div
      className={`relative inline-block ${isHovered ? 'z-50' : ''} ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Clickable text */}
      <span
        onClick={handleClick}
        className="cursor-pointer text-slate-500 hover:text-orbi-primary hover:underline transition-colors flex items-center gap-1 select-none"
        title="Nhấp để xem trang cá nhân"
      >
        <span>{count} bạn chung</span>
      </span>

      {/* Floating Hover Tooltip / Popover */}
      {isHovered && (
        <div
          className={`absolute left-0 z-[9999] w-52 p-2.5 rounded-xl bg-surface-light dark:bg-slate-900 border border-divider-light dark:border-divider-dark shadow-2xl animate-in fade-in zoom-in-95 duration-150 pointer-events-none ${
            placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="flex items-center gap-1.5 pb-1.5 mb-1.5 border-b border-divider-light/60 dark:border-divider-dark text-caption font-bold text-slate-700 dark:text-slate-300">
            <Users className="w-3 h-3 text-orbi-primary" />
            <span>Bạn chung ({count})</span>
          </div>

          {isLoading ? (
            <div className="py-2 text-center text-caption text-slate-400 flex items-center justify-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Đang tải...</span>
            </div>
          ) : mutualList.length === 0 ? (
            <p className="text-caption text-slate-400 py-1 text-center">Không có thông tin</p>
          ) : (
            <div className="space-y-1.5">
              {mutualList.map((friend) => (
                <div key={friend.userId} className="flex items-center gap-2">
                  <Avatar src={friend.avatarUrl} name={friend.displayName} size="xs" />
                  <span className="text-caption font-medium text-slate-800 dark:text-slate-200 truncate flex items-center gap-1">
                    <span className="truncate">{friend.displayName}</span>
                    <VerifiedBadge isVerified={friend.isVerified} size="sm" />
                  </span>
                </div>
              ))}

              {count > mutualList.length && (
                <p className="text-micro text-slate-400 italic pt-0.5 border-t border-divider-light/40 dark:border-divider-dark">
                  ... và {count - mutualList.length} người bạn khác
                </p>
              )}
            </div>
          )}

          {/* Tooltip triangle tail */}
          {placement === 'top' ? (
            <div className="absolute left-4 top-full w-2 h-2 -mt-1 bg-surface-light dark:bg-slate-900 border-r border-b border-divider-light dark:border-divider-dark rotate-45" />
          ) : (
            <div className="absolute left-4 bottom-full w-2 h-2 -mb-1 bg-surface-light dark:bg-slate-900 border-l border-t border-divider-light dark:border-divider-dark rotate-45" />
          )}
        </div>
      )}
    </div>
  );
};
