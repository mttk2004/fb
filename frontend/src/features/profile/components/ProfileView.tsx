import React, { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Camera, 
  MapPin, 
  Calendar, 
  Edit3, 
  User, 
  Loader2, 
  Users, 
  FileText, 
  Sparkles,
  MessageCircle,
  ShieldAlert,
  LogIn,
  BadgeCheck,
  Lock,
  X
} from 'lucide-react';
import { useChatStore } from '@/features/chat/stores/useChatStore';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VerifiedBadgeModal } from '@/features/payment/components/VerifiedBadgeModal';
import { PostCard } from '@/features/post/components/PostCard';
import { PostComposer } from '@/features/post/components/PostComposer';
import { Modal } from '@/components/ui/Modal';
import { ImageViewerModal } from '@/components/ui/ImageViewerModal';
import { profileApi } from '@/features/profile/api/profileApi';
import { postApi } from '@/features/post/api/postApi';
import { friendApi } from '@/features/friendship/api/friendApi';
import { FriendshipActionButton } from '@/features/friendship/components/FriendshipActionButton';
import { ProfileFriendsFullTab } from '@/features/profile/components/ProfileFriendsFullTab';
import { useAuthStore } from '@/features/auth/stores/useAuthStore';
import { Gender, PostResponse, FriendshipStatus } from '@/types';
import { toast } from 'sonner';

interface ProfileViewProps {
  userId?: string;
}

const formatGender = (gender?: string | null) => {
  if (!gender) return '';
  switch (gender.toUpperCase()) {
    case 'MALE':
      return 'Nam';
    case 'FEMALE':
      return 'Nữ';
    case 'OTHER':
    default:
      return 'Khác';
  }
};

const formatDob = (dobString?: string | null) => {
  if (!dobString) return '';
  const date = new Date(dobString);
  if (isNaN(date.getTime())) return dobString;
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return `${day} tháng ${month}, ${year}`;
};

const formatJoinDate = (dateStr?: string | null) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return `tháng ${month}, ${year}`;
};

export const ProfileView: React.FC<ProfileViewProps> = ({ userId }) => {
  const { usernameOrId } = useParams<{ usernameOrId?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { currentUser, setCurrentUser } = useAuthStore();
  const openChat = useChatStore((s) => s.openChat);

  const identifier = userId || usernameOrId || currentUser?.username || currentUser?.userId;
  const isUUID = identifier
    ? /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(identifier)
    : false;

  // Profile data
  const { data: profile, isLoading: isProfileLoading, error: profileError } = useQuery({
    queryKey: ['profile', identifier],
    queryFn: async () => {
      if (!identifier) throw new Error('No identifier');
      if (
        currentUser &&
        (identifier === currentUser.userId ||
          identifier.toLowerCase() === currentUser.username?.toLowerCase())
      ) {
        return profileApi.getMyProfile();
      }
      if (isUUID) {
        return profileApi.getUserProfile(identifier);
      }
      return profileApi.getProfileByUsername(identifier);
    },
    enabled: Boolean(identifier),
  });

  const targetId = profile?.userId || (isUUID ? identifier : undefined);
  const isMyProfile = Boolean(currentUser?.userId && targetId === currentUser.userId);

  // Quan hệ bạn bè (chỉ query khi đã đăng nhập)
  const { data: friendshipStatus } = useQuery({
    queryKey: ['friendship-status', targetId],
    queryFn: () => (targetId ? friendApi.getStatus(targetId) : Promise.resolve(FriendshipStatus.NONE)),
    enabled: Boolean(targetId && !isMyProfile && currentUser),
  });

  const isBlocked =
    friendshipStatus === FriendshipStatus.BLOCKED_BY_ME ||
    friendshipStatus === FriendshipStatus.BLOCKED ||
    friendshipStatus === FriendshipStatus.BLOCKED_MUTUAL;

  const isTargetBlockedError =
    (profileError as any)?.response?.status === 403 ||
    (profileError as any)?.response?.data?.code === 1204;

  // Smoothly rewrite URL to /profile/:username for beautiful URLs
  useEffect(() => {
    if (!usernameOrId && currentUser?.username) {
      navigate(`/profile/${currentUser.username}`, { replace: true });
    } else if (usernameOrId && isUUID && profile?.username) {
      navigate(`/profile/${profile.username}`, { replace: true });
    }
  }, [usernameOrId, isUUID, currentUser?.username, profile?.username, navigate]);

  const [viewingImage, setViewingImage] = useState<{ url: string; title: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'posts' | 'friends'>('posts');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isVerifiedModalOpen, setIsVerifiedModalOpen] = useState(false);
  const [isVerifiedBannerDismissed, setIsVerifiedBannerDismissed] = useState(() => {
    return sessionStorage.getItem('dismissed_verified_banner') === 'true';
  });
  const [fullName, setFullName] = useState(currentUser?.fullName || '');
  const [bio, setBio] = useState(currentUser?.bio || '');
  const [location, setLocation] = useState(currentUser?.location || '');
  const [gender, setGender] = useState<Gender>((currentUser?.gender as Gender) || Gender.MALE);
  const [dob, setDob] = useState(currentUser?.dob || '');

  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Friends count (khách vãng lai cũng có thể xem tổng số bạn bè công khai)
  const { data: friendsCount = 0 } = useQuery({
    queryKey: ['friends-count', targetId],
    queryFn: () => friendApi.countFriendsOfUser(targetId!),
    enabled: Boolean(targetId && !isBlocked),
  });

  // Mutual friends count (chỉ cho user đã đăng nhập xem người khác)
  const { data: mutualCount = 0 } = useQuery({
    queryKey: ['mutual-count', targetId],
    queryFn: () => friendApi.countMutualFriends(targetId!),
    enabled: Boolean(targetId && !isMyProfile && currentUser && !isBlocked),
  });

  // Wall Posts (Offset pagination: GET /api/v1/users/{userId}/posts?page=0&size=10)
  const { data: wallPostsData, isLoading: isPostsLoading } = useQuery({
    queryKey: ['posts', 'user', targetId],
    queryFn: () => postApi.getUserPosts(targetId!, { page: 0, size: 10 }),
    enabled: Boolean(targetId && !isBlocked),
  });

  const updateProfileMutation = useMutation({
    mutationFn: () =>
      profileApi.updateProfile({
        fullName,
        bio,
        location,
        gender,
        dob,
      }),
    onSuccess: (updated) => {
      toast.success('Đã cập nhật hồ sơ cá nhân thành công!');
      setCurrentUser(updated);
      queryClient.invalidateQueries({ queryKey: ['profile', targetId] });
      setIsEditModalOpen(false);
    },
    onError: () => {
      toast.error('Có lỗi xảy ra khi cập nhật hồ sơ');
    },
  });

  const handleAvatarFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingAvatar(true);
    try {
      const urls = await postApi.uploadMultipleMedia([file]);
      if (urls.length > 0) {
        await profileApi.updateAvatar(urls[0]);
        toast.success('Đã cập nhật ảnh đại diện thành công!');
        if (currentUser) {
          setCurrentUser({ ...currentUser, avatarUrl: urls[0] });
        }
        queryClient.invalidateQueries({ queryKey: ['profile', targetId] });
      }
    } catch {
      toast.error('Không thể tải ảnh đại diện lên MinIO');
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleCoverFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingCover(true);
    try {
      const urls = await postApi.uploadMultipleMedia([file]);
      if (urls.length > 0) {
        await profileApi.updateCover(urls[0]);
        toast.success('Đã cập nhật ảnh bìa thành công!');
        if (currentUser) {
          setCurrentUser({ ...currentUser, coverUrl: urls[0] });
        }
        queryClient.invalidateQueries({ queryKey: ['profile', targetId] });
      }
    } catch {
      toast.error('Không thể tải ảnh bìa lên MinIO');
    } finally {
      setIsUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const wallPosts = isBlocked ? [] : (wallPostsData?.content || []);

  if (isProfileLoading) {
    return (
      <div className="p-16 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark flex flex-col items-center justify-center gap-3 text-slate-500 text-sm">
        <Loader2 className="w-6 h-6 animate-spin text-fb-primary" />
        <span>Đang tải thông tin trang cá nhân...</span>
      </div>
    );
  }

  if (isTargetBlockedError) {
    return (
      <div className="p-12 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-sm space-y-2">
        <ShieldAlert className="w-12 h-12 text-amber-500 mx-auto mb-2" />
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Trang cá nhân không khả dụng
        </h3>
        <p className="text-xs text-slate-400 max-w-sm mx-auto">
          Nội dung này hiện không khả dụng hoặc bạn không có quyền xem trang cá nhân này.
        </p>
      </div>
    );
  }

  if (!targetId) {
    return (
      <div className="p-12 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-sm">
        Không tìm thấy trang cá nhân hoặc người dùng không tồn tại.
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      {/* Hidden file inputs for avatar and cover upload */}
      <input
        type="file"
        ref={avatarInputRef}
        onChange={handleAvatarFileSelected}
        accept="image/png,image/jpeg"
        className="hidden"
      />
      <input
        type="file"
        ref={coverInputRef}
        onChange={handleCoverFileSelected}
        accept="image/png,image/jpeg"
        className="hidden"
      />

      {/* Cảnh báo tài khoản bị tạm khóa (Suspended Account Banner) */}
      {profile?.isActive === false && (
        <div className="p-4 rounded-2xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 flex items-start gap-3.5 shadow-xs animate-fade-in">
          <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                Tài khoản này hiện đang bị tạm khóa
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-200/80 dark:bg-rose-900/80 text-rose-800 dark:text-rose-300">
                Đình chỉ hoạt động
              </span>
            </div>
            <p className="text-xs text-rose-700 dark:text-rose-400 mt-1 leading-relaxed">
              Chủ tài khoản đã bị tạm dừng hoạt động do vi phạm Tiêu chuẩn Cộng đồng hoặc chính sách hệ thống. Các tính năng tương tác (gửi tin nhắn, kết bạn) đã bị vô hiệu hóa.
            </p>
          </div>
        </div>
      )}

      {/* Cover & Avatar Header Card */}
      <div className="bg-surface-light dark:bg-surface-dark rounded-xl overflow-hidden shadow-card border border-divider-light/60 dark:border-divider-dark">
        {/* Cover Photo */}
        <div
          onClick={() => {
            if (profile?.coverUrl) {
              setViewingImage({
                url: profile.coverUrl,
                title: `Ảnh bìa của ${profile.fullName}`,
              });
            }
          }}
          className={`relative h-48 sm:h-72 w-full bg-slate-300 dark:bg-slate-800 ${
            profile?.coverUrl ? 'cursor-pointer group' : ''
          }`}
          title={profile?.coverUrl ? 'Nhấp để xem ảnh bìa' : undefined}
        >
          {profile?.coverUrl && (
            <img
              src={profile.coverUrl}
              alt="Cover"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:opacity-95 transition-opacity"
            />
          )}
          {isMyProfile && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                coverInputRef.current?.click();
              }}
              disabled={isUploadingCover}
              className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50 z-10"
            >
              {isUploadingCover ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
              <span>{isUploadingCover ? 'Đang tải lên...' : 'Chỉnh sửa ảnh bìa'}</span>
            </button>
          )}
        </div>

        {/* Profile Info Header */}
        <div className="px-6 pb-6 pt-3 relative">
          <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4 -mt-16 sm:-mt-20">
            {/* Avatar */}
            <div className="relative">
              {profile?.isVerified && (
                <div className="absolute -inset-[2.5px] rounded-full overflow-hidden pointer-events-none z-0 neon-glow-lg">
                  <div className="w-[200%] h-[200%] -top-[50%] -left-[50%] absolute animate-neon-spin bg-[conic-gradient(from_0deg,#00f0ff,#0070f3,#7928ca,#ff0080,#ff4d4d,#00dfd8,#00f0ff)]" />
                </div>
              )}
              <div
                onClick={() => {
                  if (profile?.avatarUrl) {
                    setViewingImage({
                      url: profile.avatarUrl,
                      title: `Ảnh đại diện của ${profile.fullName}`,
                    });
                  }
                }}
                className={`relative z-10 w-32 h-32 sm:w-36 sm:h-36 rounded-full border-4 border-surface-light dark:border-surface-dark overflow-hidden bg-slate-200 shadow-md flex items-center justify-center ${
                  profile?.avatarUrl ? 'cursor-pointer hover:opacity-95 transition-all' : ''
                }`}
                title={profile?.avatarUrl ? 'Nhấp để xem ảnh đại diện phóng to' : undefined}
              >
                <Avatar
                  src={profile?.avatarUrl}
                  name={profile?.fullName || 'User'}
                  size="2xl"
                  isVerified={false}
                  className="w-full h-full"
                />
              </div>
              {isMyProfile && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    avatarInputRef.current?.click();
                  }}
                  disabled={isUploadingAvatar}
                  title="Đổi ảnh đại diện"
                  className="absolute bottom-2 right-2 p-2 rounded-full bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 shadow-sm transition-colors disabled:opacity-50 z-10"
                >
                  {isUploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                </button>
              )}
            </div>

            {/* Profile Action button */}
            {isMyProfile ? (
              <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
                {!profile?.isVerified && (
                  <button
                    onClick={() => setIsVerifiedModalOpen(true)}
                    className="px-3.5 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/50 text-fb-primary font-semibold text-xs flex items-center gap-1.5 transition-colors border border-blue-200 dark:border-blue-900/60 shadow-xs cursor-pointer"
                    title="Đăng ký Meta Verified (Dấu tích xanh)"
                  >
                    <BadgeCheck className="w-4 h-4 fill-fb-primary text-white" />
                    <span>Đăng ký Tích Xanh</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    setFullName(profile?.fullName || '');
                    setBio(profile?.bio || '');
                    setLocation(profile?.location || '');
                    setGender((profile?.gender as Gender) || Gender.MALE);
                    setDob(profile?.dob || '');
                    setIsEditModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Chỉnh sửa trang cá nhân</span>
                </button>
              </div>
            ) : !currentUser ? (
              <button
                type="button"
                onClick={() => navigate(`/login?redirect=${encodeURIComponent(window.location.pathname)}`)}
                className="px-4 py-2 rounded-xl bg-fb-primary hover:bg-fb-primary-hover text-white font-semibold text-xs flex items-center gap-2 transition-all shadow-sm hover:shadow-md active:scale-95 cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập để kết nối với {profile?.fullName || 'người dùng này'}</span>
              </button>
            ) : profile?.isActive === false ? (
              <div className="flex items-center gap-2">
                <div className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 font-semibold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 select-none">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>Tài khoản bị khóa</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <FriendshipActionButton
                  targetUserId={targetId}
                  targetUserName={profile?.fullName}
                  isTargetActive={profile?.isActive}
                />
                {!isBlocked && (
                  <button
                    onClick={() => {
                      openChat({
                        userId: targetId,
                        fullName: profile?.fullName || 'Người dùng',
                        avatarUrl: profile?.avatarUrl,
                      });
                    }}
                    className="px-3.5 py-2 rounded-lg bg-fb-primary hover:bg-fb-primary/90 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                    title="Gửi tin nhắn"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Nhắn tin</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* User Bio & Meta */}
          <div className="mt-3 text-center sm:text-left space-y-1.5">
            <div>
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
                  <span>{profile?.fullName}</span>
                  {profile?.isVerified && <VerifiedBadge size="lg" />}
                  {profile?.isActive === false && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                      <Lock className="w-3 h-3 text-rose-500" />
                      Đã bị khóa
                    </span>
                  )}
                </h1>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">@{profile?.username}</p>
            </div>

            {profile?.isVerified && (
              <div className="flex items-center justify-center sm:justify-start pt-0.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/40 text-fb-primary border border-blue-200/80 dark:border-blue-800/80 shadow-xs">
                  <BadgeCheck className="w-4 h-4 fill-fb-primary text-white" />
                  <span>Tài khoản chính chủ đã xác minh (Meta Verified)</span>
                </span>
              </div>
            )}

            {/* Friends count summary */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs text-slate-500 font-medium pt-0.5">
              <span className="hover:underline cursor-pointer" onClick={() => setActiveTab('friends')}>
                <strong className="text-slate-800 dark:text-slate-200 font-bold">{friendsCount}</strong> người bạn
              </span>
            </div>

            {profile?.bio && (
              <p className="text-sm text-slate-700 dark:text-slate-300 max-w-xl pt-1">
                {profile.bio}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs text-slate-500 pt-2">
              {profile?.createdAt && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Gia nhập vào{' '}
                    <strong className="font-semibold text-slate-700 dark:text-slate-300">
                      {formatJoinDate(profile.createdAt)}
                    </strong>
                  </span>
                </div>
              )}
              {profile?.location && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                  <span>Sống tại <strong className="font-semibold text-slate-700 dark:text-slate-300">{profile.location}</strong></span>
                </div>
              )}
              {profile?.dob && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <span>Ngày sinh: <strong className="font-semibold text-slate-700 dark:text-slate-300">{formatDob(profile.dob)}</strong></span>
                </div>
              )}
              {profile?.gender && (
                <div className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  <span>Giới tính: <strong className="font-semibold text-slate-700 dark:text-slate-300">{formatGender(profile.gender)}</strong></span>
                </div>
              )}
            </div>

            {/* Dòng hiển thị bạn chung phía dưới ngày sinh, giới tính */}
            {!isMyProfile && !isBlocked && mutualCount > 0 && (
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium pt-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>
                  <strong>{profile?.fullName}</strong> có{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('friends')}
                    className="font-bold underline hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                  >
                    {mutualCount} bạn chung
                  </button>{' '}
                  với bạn
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Profile Navigation Tabs (Bài viết | Bạn bè) */}
        {!isBlocked && (
          <div className="px-6 border-t border-divider-light/60 dark:border-divider-dark flex items-center gap-2 bg-slate-50/50 dark:bg-slate-900/20">
            <button
              onClick={() => setActiveTab('posts')}
              className={`px-4 py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all ${
                activeTab === 'posts'
                  ? 'border-fb-primary text-fb-primary'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Bài viết</span>
            </button>

            <button
              onClick={() => setActiveTab('friends')}
              className={`px-4 py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all ${
                activeTab === 'friends'
                  ? 'border-fb-primary text-fb-primary'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Bạn bè</span>
            </button>
          </div>
        )}
      </div>

      {/* Call to action (CTA): Khuyến khích đăng ký Tích Xanh chính chủ (Meta Verified) */}
      {isMyProfile && !profile?.isVerified && !isVerifiedBannerDismissed && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-blue-50/90 via-sky-50/80 to-indigo-50/80 dark:from-blue-950/40 dark:via-slate-900/80 dark:to-indigo-950/40 border border-blue-200/80 dark:border-blue-900/60 p-5 sm:p-6 shadow-xs animate-fade-in">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2 flex-1 pr-6 sm:pr-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Bạn chưa kích hoạt dấu tích xanh</span>
                  <BadgeCheck className="w-5 h-5 fill-fb-primary text-white shrink-0" />
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Nhận tích xanh chính chủ để khẳng định uy tín, mở rộng phạm vi tiếp cận bài viết và trải nghiệm các tính năng độc quyền. Nâng cấp hồ sơ của bạn ngay hôm nay.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsVerifiedModalOpen(true)}
                  className="px-5 py-2.5 rounded-full bg-fb-primary hover:bg-fb-primary-hover text-white font-bold text-xs sm:text-sm shadow-xs hover:shadow-md transition-all active:scale-95 cursor-pointer inline-flex items-center gap-2"
                >
                  <BadgeCheck className="w-4 h-4 fill-white text-fb-primary" />
                  <span>Nhận tích xanh ngay</span>
                </button>
              </div>
            </div>

            {/* Nút đóng/ẩn banner */}
            <button
              type="button"
              onClick={() => {
                setIsVerifiedBannerDismissed(true);
                sessionStorage.setItem('dismissed_verified_banner', 'true');
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/5 transition-colors absolute top-4 right-4 sm:static"
              title="Ẩn thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Thông báo trạng thái nếu đang chặn người dùng này */}
      {isBlocked && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200 shadow-xs">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Bạn đã chặn người dùng này. Bạn có thể nhấn vào nút "Bỏ chặn" ở trên để kết nối lại và xem các bài viết của họ.</span>
        </div>
      )}

      {/* Main Tab Content */}
      {isBlocked ? (
        <div className="p-10 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
          <ShieldAlert className="w-10 h-10 text-amber-500 mb-1" />
          <p className="font-semibold text-sm text-slate-800 dark:text-slate-200">Bài viết đã bị ẩn</p>
          <p className="text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
            Bạn đã chặn người dùng này nên không thể xem bài viết hoặc danh sách bạn bè của họ. Bấm nút <strong>Bỏ chặn</strong> phía trên nếu bạn muốn xem lại nội dung.
          </p>
        </div>
      ) : activeTab === 'friends' ? (
        <ProfileFriendsFullTab
          targetUserId={targetId}
          isMyProfile={isMyProfile}
          targetUserName={profile?.fullName}
        />
      ) : (
        <div className="space-y-3">
          {isMyProfile && <PostComposer />}
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 px-1">
            Bài viết của {profile?.fullName}
          </h3>

          {isPostsLoading ? (
            <div className="p-8 text-center text-xs text-slate-400">Đang tải bài viết...</div>
          ) : wallPosts.length === 0 ? (
            <div className="p-8 text-center bg-surface-light dark:bg-surface-dark rounded-xl border border-divider-light/60 dark:border-divider-dark text-slate-500 text-xs">
              Chưa có bài viết nào trên dòng thời gian.
            </div>
          ) : (
            wallPosts.map((post: PostResponse) => <PostCard key={post.id} post={post} />)
          )}
        </div>
      )}

      {/* Edit Profile Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Chỉnh sửa thông tin cá nhân"
      >
        <div className="p-4 space-y-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Họ và tên
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Tiểu sử (Bio)
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100 resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Tỉnh / Thành phố
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                Giới tính
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender)}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
              >
                <option value={Gender.MALE}>Nam</option>
                <option value={Gender.FEMALE}>Nữ</option>
                <option value={Gender.OTHER}>Khác</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              Ngày sinh
            </label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border-none focus:ring-1 focus:ring-fb-primary text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsEditModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={() => updateProfileMutation.mutate()}
              disabled={updateProfileMutation.isPending}
              className="px-4 py-2 rounded-lg bg-fb-primary text-white font-semibold hover:bg-fb-primary-hover"
            >
              {updateProfileMutation.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Meta Verified Lifetime Modal */}
      <VerifiedBadgeModal
        isOpen={isVerifiedModalOpen}
        onClose={() => setIsVerifiedModalOpen(false)}
      />

      {/* Fullscreen Image Lightbox with Zoom In/Out */}
      <ImageViewerModal
        isOpen={Boolean(viewingImage)}
        onClose={() => setViewingImage(null)}
        images={viewingImage ? [viewingImage.url] : []}
        title={viewingImage?.title}
      />
    </div>
  );
};
