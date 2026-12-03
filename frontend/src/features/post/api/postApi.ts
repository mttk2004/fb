import { apiClient } from '@/lib/axios';
import {
  PostResponse,
  PostVisibility,
  CursorPagedResponse,
  PagedResponse,
  CommentResponse,
  UserSummary,
} from '@/types';

export interface CreatePostPayload {
  content: string;
  visibility: PostVisibility;
  mediaUrls: string[];
}

export interface UpdatePostPayload {
  content?: string;
  visibility: PostVisibility;
  mediaUrls?: string[];
}

const normalizePost = (post: any): PostResponse => ({
  id: post.id,
  authorId: post.authorId || post.userId || post.author?.id,
  userId: post.userId || post.authorId,
  author: {
    id: post.author?.id || post.authorId || post.userId,
    username: post.author?.username || undefined,
    fullName: post.author?.fullName || post.author?.displayName || 'Người dùng',
    displayName: post.author?.displayName || post.author?.fullName || 'Người dùng',
    avatarUrl: post.author?.avatarUrl,
    isVerified: Boolean(post.author?.isVerified ?? post.isVerified),
  },
  content: post.content,
  mediaUrls: post.mediaUrls || [],
  visibility: post.visibility || PostVisibility.PUBLIC,
  likesCount: Number(post.likesCount || 0),
  commentsCount: Number(post.commentsCount || 0),
  isLiked: Boolean(post.isLiked ?? post.isLikedByMe ?? false),
  isLikedByMe: Boolean(post.isLikedByMe ?? post.isLiked ?? false),
  isEdited: Boolean(post.isEdited),
  createdAt: post.createdAt,
  updatedAt: post.updatedAt,
});

const normalizeComment = (comment: any): CommentResponse => ({
  id: comment.id,
  postId: comment.postId,
  authorId: comment.authorId || comment.userId || comment.author?.id,
  userId: comment.userId || comment.authorId,
  author: {
    id: comment.author?.id || comment.userId || comment.authorId,
    username: comment.author?.username || undefined,
    fullName: comment.author?.fullName || comment.author?.displayName || 'Người dùng',
    displayName: comment.author?.displayName || comment.author?.fullName || 'Người dùng',
    avatarUrl: comment.author?.avatarUrl,
    isVerified: Boolean(comment.author?.isVerified ?? comment.isVerified),
  },
  content: comment.content,
  parentId: comment.parentId || null,
  likesCount: Number(comment.likesCount || 0),
  replyCount: Number(comment.replyCount || 0),
  isLiked: Boolean(comment.isLiked ?? comment.isLikedByMe ?? false),
  isLikedByMe: Boolean(comment.isLikedByMe ?? comment.isLiked ?? false),
  isEdited: Boolean(comment.isEdited),
  replies: Array.isArray(comment.replies) ? comment.replies.map(normalizeComment) : [],
  createdAt: comment.createdAt,
  updatedAt: comment.updatedAt,
});

export interface TrendingHashtag {
  tag: string;
  count: number;
}

export const postApi = {
  // Keyset Cursor Pagination for News Feed
  getFeed: async (params?: { cursor?: string; size?: number }): Promise<CursorPagedResponse<PostResponse>> => {
    const response = await apiClient.get('/api/v1/posts/feed', { params });
    const data = response.data?.data || response.data;
    const content = (data?.content || []).map(normalizePost);
    return {
      content,
      nextCursor: data?.nextCursor,
      hasMore: Boolean(data?.hasMore),
      size: data?.size || 10,
    };
  },

  // Offset Pagination for User's Wall Posts
  getMyPosts: async (params?: { page?: number; size?: number }): Promise<PagedResponse<PostResponse>> => {
    const response = await apiClient.get('/api/v1/users/me/posts', { params });
    const data = response.data?.data || response.data;
    const content = (data?.content || []).map(normalizePost);
    return {
      content,
      page: data?.page || 0,
      size: data?.size || 10,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  getUserPosts: async (userId: string, params?: { page?: number; size?: number }): Promise<PagedResponse<PostResponse>> => {
    const response = await apiClient.get(`/api/v1/users/${userId}/posts`, { params });
    const data = response.data?.data || response.data;
    const content = (data?.content || []).map(normalizePost);
    return {
      content,
      page: data?.page || 0,
      size: data?.size || 10,
      totalElements: data?.totalElements || content.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  getPostById: async (postId: string): Promise<PostResponse> => {
    const response = await apiClient.get(`/api/v1/posts/${postId}`);
    return normalizePost(response.data?.data || response.data);
  },

  createPost: async (payload: CreatePostPayload): Promise<PostResponse> => {
    const response = await apiClient.post('/api/v1/posts', payload);
    return normalizePost(response.data?.data || response.data);
  },

  updatePost: async (postId: string, payload: UpdatePostPayload): Promise<PostResponse> => {
    const response = await apiClient.put(`/api/v1/posts/${postId}`, payload);
    return normalizePost(response.data?.data || response.data);
  },

  deletePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/posts/${postId}`);
  },

  // Separate Like & Unlike methods
  likePost: async (postId: string): Promise<void> => {
    await apiClient.post(`/api/v1/posts/${postId}/likes`);
  },

  unlikePost: async (postId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/posts/${postId}/likes`);
  },

  getPostLikes: async (postId: string, page = 0, size = 20): Promise<PagedResponse<UserSummary>> => {
    const response = await apiClient.get(`/api/v1/posts/${postId}/likes`, { params: { page, size } });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return {
      content: list.map((item: any) => ({
        id: item.id || item.userId,
        fullName: item.displayName || item.fullName || 'Người dùng',
        displayName: item.displayName || item.fullName || 'Người dùng',
        avatarUrl: item.avatarUrl,
        username: item.username,
        isVerified: Boolean(item.isVerified),
      })),
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || list.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  // Comments
  getComments: async (postId: string, params?: { page?: number; size?: number }): Promise<CommentResponse[]> => {
    const response = await apiClient.get(`/api/v1/posts/${postId}/comments`, { params });
    const resData = response.data?.data || response.data;
    const list = Array.isArray(resData) ? resData : (Array.isArray(resData?.content) ? resData.content : []);
    return list.map(normalizeComment);
  },

  createComment: async (
    postId: string,
    payload: { content: string; parentId?: string | null }
  ): Promise<CommentResponse> => {
    const response = await apiClient.post(`/api/v1/posts/${postId}/comments`, payload);
    return normalizeComment(response.data?.data || response.data);
  },

  updateComment: async (
    postId: string,
    commentId: string,
    payload: { content: string }
  ): Promise<CommentResponse> => {
    const response = await apiClient.put(`/api/v1/posts/${postId}/comments/${commentId}`, payload);
    return normalizeComment(response.data?.data || response.data);
  },

  deleteComment: async (postId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/posts/${postId}/comments/${commentId}`);
  },

  likeComment: async (postId: string, commentId: string): Promise<void> => {
    await apiClient.post(`/api/v1/posts/${postId}/comments/${commentId}/likes`);
  },

  unlikeComment: async (postId: string, commentId: string): Promise<void> => {
    await apiClient.delete(`/api/v1/posts/${postId}/comments/${commentId}/likes`);
  },

  getCommentLikes: async (
    postId: string,
    commentId: string,
    page = 0,
    size = 20
  ): Promise<PagedResponse<UserSummary>> => {
    const response = await apiClient.get(`/api/v1/posts/${postId}/comments/${commentId}/likes`, {
      params: { page, size },
    });
    const data = response.data?.data || response.data;
    const list = data?.content || (Array.isArray(data) ? data : []);
    return {
      content: list.map((item: any) => ({
        id: item.id || item.userId,
        fullName: item.displayName || item.fullName || 'Người dùng',
        displayName: item.displayName || item.fullName || 'Người dùng',
        avatarUrl: item.avatarUrl,
        username: item.username,
        isVerified: Boolean(item.isVerified),
      })),
      page: data?.page || 0,
      size: data?.size || size,
      totalElements: data?.totalElements || list.length,
      totalPages: data?.totalPages || 1,
      last: Boolean(data?.last),
    };
  },

  getCommentReplies: async (
    postId: string,
    commentId: string,
    params?: { page?: number; size?: number }
  ): Promise<CommentResponse[]> => {
    const response = await apiClient.get(`/api/v1/posts/${postId}/comments/${commentId}/replies`, { params });
    const data = response.data?.data || response.data;
    const list = Array.isArray(data) ? data : (Array.isArray(data?.content) ? data.content : []);
    return list.map(normalizeComment);
  },

  // Batch Media Upload (multipart files[]) to MinIO
  uploadMultipleMedia: async (files: File[]): Promise<string[]> => {
    const formData = new FormData();
    files.forEach((file) => {
      formData.append('files', file);
    });
    const response = await apiClient.post('/api/v1/media/upload-multiple', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    const items = response.data?.data || response.data || [];
    if (Array.isArray(items)) {
      return items.map((item: any) => (typeof item === 'string' ? item : item.url)).filter(Boolean);
    }
    return [];
  },

  getTrendingHashtags: async (limit = 6): Promise<TrendingHashtag[]> => {
    const response = await apiClient.get('/api/v1/posts/trending-hashtags', {
      params: { limit },
    });
    const data = response.data?.data || response.data;
    return Array.isArray(data) ? data : [];
  },
};
