CREATE TABLE friendships (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    requester_id VARCHAR(255) NOT NULL,
    receiver_id VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL,

    -- Các trường của BaseEntity
    created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    deleted BOOLEAN NOT NULL DEFAULT false,
    deleted_at TIMESTAMP(6) WITH TIME ZONE,
    deleted_by VARCHAR(255),
    updated_at TIMESTAMP(6) WITH TIME ZONE,

    -- Đảm bảo A gửi lời mời cho B thì không gửi được nữa
    CONSTRAINT unique_friendship UNIQUE (requester_id, receiver_id)
);
