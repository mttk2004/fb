CREATE TABLE user_profiles (
    id VARCHAR(255) NOT NULL PRIMARY KEY,
    avatar_url VARCHAR(255),
    bio VARCHAR(200),
    first_name VARCHAR(255),
    last_name VARCHAR(255),
    user_id VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    deleted BOOLEAN NOT NULL,
    deleted_at TIMESTAMP(6) WITH TIME ZONE,
    deleted_by VARCHAR(255),
    updated_at TIMESTAMP(6) WITH TIME ZONE
);
