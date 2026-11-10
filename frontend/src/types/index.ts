export enum PostVisibility {
  PUBLIC = 'PUBLIC',
  FRIENDS_ONLY = 'FRIENDS_ONLY',
  PRIVATE = 'PRIVATE',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
}

export enum FriendshipStatus {
  NONE = 'NONE',
  SELF = 'SELF',
  FRIENDS = 'FRIENDS',
  ACCEPTED = 'ACCEPTED',
  PENDING_SENT = 'PENDING_SENT',
  PENDING_RECEIVED = 'PENDING_RECEIVED',
  BLOCKED = 'BLOCKED',
  BLOCKED_BY_ME = 'BLOCKED_BY_ME',
  BLOCKED_BY_TARGET = 'BLOCKED_BY_TARGET',
  BLOCKED_MUTUAL = 'BLOCKED_MUTUAL',
}

export interface FriendProfileItem {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  username?: string;
  isVerified?: boolean;
}

export enum NotificationType {
  FRIEND_REQUEST = 'FRIEND_REQUEST',
  FRIEND_ACCEPT = 'FRIEND_ACCEPT',
  POST_LIKE = 'POST_LIKE',
  POST_COMMENT = 'POST_COMMENT',
  COMMENT_REPLY = 'COMMENT_REPLY',
  SYSTEM_WARNING = 'SYSTEM_WARNING',
}

export interface ApiResponse<T> {
  code?: number;
  success?: boolean;
  message?: string;
  data: T;
  timestamp?: string;
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface CursorPagedResponse<T> {
  content: T[];
  nextCursor?: string;
  hasMore: boolean;
  size: number;
}

export interface UserSummary {
  id: string;
  userId?: string;
  username?: string;
  fullName?: string;
  displayName?: string;
  avatarUrl?: string | null;
  isVerified?: boolean;
}

export interface UserProfile {
  userId: string;
  username: string;
  fullName: string;
  bio?: string | null;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  dob?: string | null;
  gender?: Gender | string | null;
  location?: string | null;
  createdAt?: string;
  isVerified?: boolean;
  role?: string;
  isActive?: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalPosts: number;
  totalVipOrders: number;
  totalRevenue: number;
}

export interface AdminPaymentOrder {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  orderCode: number;
  amount: number;
  packageType: string;
  status: string;
  paymentMethod: string;
  transactionNo?: string;
  bankCode?: string;
  description?: string;
  createdAt: string;
}

export interface AdminUserItem {
  id: string;
  userId: string;
  username: string;
  firstName?: string;
  lastName?: string;
  fullName: string;
  avatarUrl?: string | null;
  coverUrl?: string | null;
  dob?: string | null;
  gender?: string | null;
  bio?: string | null;
  role: string;
  isActive: boolean;
  isVerified?: boolean;
}

export interface PostResponse {
  id: string;
  authorId?: string;
  userId?: string;
  author: UserSummary;
  content: string;
  mediaUrls: string[];
  visibility: PostVisibility;
  likesCount: number;
  commentsCount: number;
  isLiked?: boolean;
  isLikedByMe?: boolean;
  isEdited?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CommentResponse {
  id: string;
  postId: string;
  authorId?: string;
  userId?: string;
  author: UserSummary;
  content: string;
  parentId?: string | null;
  likesCount: number;
  isLiked?: boolean;
  isLikedByMe?: boolean;
  isEdited?: boolean;
  replyCount?: number;
  replies?: CommentResponse[];
  createdAt: string;
  updatedAt?: string;
}

export interface FriendResponse {
  friendshipId: string;
  userId?: string;
  displayName?: string;
  avatarUrl?: string | null;
  friend: UserSummary;
  status: FriendshipStatus;
  mutualFriendsCount?: number;
  createdAt?: string;
}

export interface NotificationResponse {
  id: string;
  recipientId: string;
  actor: UserSummary;
  type: NotificationType;
  content: string;
  targetId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
}

export interface ConversationSummary {
  conversationId: string;
  otherUserId: string;
  lastMessage: string;
  lastSenderId: string;
  lastMessageAt: string;
  unreadCount: number;
}

