CREATE TABLE blocked_connections_cache (
    user_id VARCHAR(255) NOT NULL,
    blocked_user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL,
    PRIMARY KEY (user_id, blocked_user_id)
);

CREATE INDEX idx_blocked_connections_blocked_user_id ON blocked_connections_cache(blocked_user_id);
