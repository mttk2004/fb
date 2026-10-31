package com.facebookmini.friendship.entity;


import com.facebookmini.common.exception.BusinessException;
import com.facebookmini.common.exception.ErrorCode;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

public enum FriendshipStatus {
    PENDING {
        @Override
        public void handleSendRequest(Friendship fs, String reqId, String recId) {
            // Nếu trước đây đối phương đã gửi yêu cầu kết bạn cho mình
            if (Objects.equals(fs.getRequesterId(), recId)) {
                fs.transitionTo(ACCEPTED);
            } else {
                throw new BusinessException(ErrorCode.FRIEND_REQUEST_ALREADY_SENT);
            }
        }

        @Override
        public void handleAccept(Friendship fs, String currentUserId) {
            if (!Objects.equals(fs.getReceiverId(), currentUserId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
            fs.transitionTo(ACCEPTED);
        }

        @Override
        public void handleReject(Friendship fs, String currentUserId) {
            if (!Objects.equals(fs.getReceiverId(), currentUserId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
            fs.transitionTo(REJECTED);
        }

        @Override
        public void handleCancel(Friendship fs, String currentUserId) {
            if (!Objects.equals(fs.getRequesterId(), currentUserId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
        }
    },

    ACCEPTED {
        @Override
        public void handleSendRequest(Friendship fs, String reqId, String recId) {
            throw new BusinessException(ErrorCode.ALREADY_FRIENDS);
        }

        @Override
        public void handleUnfriend(Friendship fs, String currentUserId) {
            if (!Objects.equals(fs.getRequesterId(), currentUserId) &&
                !Objects.equals(fs.getReceiverId(), currentUserId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
        }
    },

    REJECTED {
        @Override
        public void handleSendRequest(Friendship fs, String reqId, String recId) {
            // Nếu người từng bị từ chối cố tình bấm gửi lại
            if (Objects.equals(fs.getRequesterId(), reqId)) {
                Instant lastActionTime = fs.getUpdatedAt() != null ? fs.getUpdatedAt() : fs.getCreatedAt();
                if (lastActionTime != null) {
                    Instant unlockTime = lastActionTime.plus(REJECTED_COOLDOWN_HOURS, ChronoUnit.HOURS);
                    if (Instant.now().isBefore(unlockTime)) {
                        throw new BusinessException(ErrorCode.FRIEND_REQUEST_COOLDOWN);
                    }
                }
            }

            // Đã hết 24h HOẶC đối phương (người từ chối trước đó) gửi lời mời ngược lại
            fs.setRequesterId(reqId);
            fs.setReceiverId(recId);
            fs.transitionTo(PENDING);
        }
    },

    BLOCKED {
        @Override
        public void handleSendRequest(Friendship fs, String reqId, String recId) {
            throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
        }

        @Override
        public void handleBlock(Friendship fs, String blockerId, String blockedId) {
            // Nếu chính mình đã chặn họ rồi thì giữ nguyên (Idempotent)
            if (Objects.equals(fs.getRequesterId(), blockerId)) {
                return;
            }
            // Đối phương đang bị chặn nhưng cũng muốn chặn lại -> Chuyển sang chặn 2 chiều (Mutual Block)
            fs.transitionTo(BLOCKED_MUTUAL);
        }

        @Override
        public void handleUnblock(Friendship fs, String currentUserId) {
            // Chỉ người đã thực hiện Block mới được gỡ Block
            if (!Objects.equals(fs.getRequesterId(), currentUserId)) {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
        }
    },

    BLOCKED_MUTUAL {
        @Override
        public void handleSendRequest(Friendship fs, String reqId, String recId) {
            throw new BusinessException(ErrorCode.USER_IS_BLOCKED);
        }

        @Override
        public void handleBlock(Friendship fs, String blockerId, String blockedId) {
            // Cả hai bên đều đã chặn nhau -> Giữ nguyên (Idempotent)
        }

        @Override
        public void handleUnblock(Friendship fs, String currentUserId) {
            // Nếu người chặn ban đầu (requesterId) gỡ chặn:
            if (Objects.equals(fs.getRequesterId(), currentUserId)) {
                // Đổi quyền sở hữu người chặn đơn phương sang cho receiverId
                String remainingBlocker = fs.getReceiverId();
                fs.setRequesterId(remainingBlocker);
                fs.setReceiverId(currentUserId);
                fs.transitionTo(BLOCKED);
            } else if (Objects.equals(fs.getReceiverId(), currentUserId)) {
                // Nếu người chặn sau (receiverId) gỡ chặn: chỉ còn requesterId chặn
                fs.transitionTo(BLOCKED);
            } else {
                throw new BusinessException(ErrorCode.FORBIDDEN);
            }
        }
    };

    public boolean isBlocked() {
        return this == BLOCKED || this == BLOCKED_MUTUAL;
    }

    public abstract void handleSendRequest(Friendship fs, String reqId, String recId);

    public void handleBlock(Friendship fs, String blockerId, String blockedId) {
        fs.setRequesterId(blockerId);
        fs.setReceiverId(blockedId);
        fs.transitionTo(BLOCKED);
    }

    public void handleAccept(Friendship fs, String currentUserId) {
        throw new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND);
    }

    public void handleReject(Friendship fs, String currentUserId) {
        throw new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND);
    }

    public void handleCancel(Friendship fs, String currentUserId) {
        throw new BusinessException(ErrorCode.FRIEND_REQUEST_NOT_FOUND);
    }

    public void handleUnfriend(Friendship fs, String currentUserId) {
        throw new BusinessException(ErrorCode.NOT_FRIENDS);
    }

    public void handleUnblock(Friendship fs, String currentUserId) {
        throw new BusinessException(ErrorCode.USER_NOT_BLOCKED);
    }

    private static final int REJECTED_COOLDOWN_HOURS = 24;
}
