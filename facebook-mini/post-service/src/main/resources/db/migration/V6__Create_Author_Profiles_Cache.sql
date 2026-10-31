CREATE TABLE IF NOT EXISTS author_profiles_cache (
    user_id VARCHAR(255) PRIMARY KEY,
    display_name VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(1000),
    updated_at TIMESTAMP NOT NULL
);
