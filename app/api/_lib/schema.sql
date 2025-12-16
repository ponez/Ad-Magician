-- Ad Magician Database Schema
-- Run this SQL in your PostgreSQL database before starting the app

-- Users table: stores Divar OAuth user info and tokens
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  divar_user_id VARCHAR(255) UNIQUE, -- Divar's user identifier (if available)
  phone VARCHAR(20), -- User's phone number from Divar
  access_token TEXT, -- Divar OAuth access token (nullable so sessions can be cleared)
  refresh_token TEXT, -- Divar OAuth refresh token
  expires_at TIMESTAMP, -- When the access token expires
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- If the table existed from an older schema, ensure this column is nullable.
ALTER TABLE IF EXISTS users ALTER COLUMN access_token DROP NOT NULL;

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_divar_user_id ON users(divar_user_id);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);

-- Payments table: stores Zarinpal payment transactions
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zarinpal_authority VARCHAR(255) UNIQUE, -- Zarinpal payment authority code
  amount INTEGER NOT NULL, -- Amount in Rials
  status VARCHAR(50) NOT NULL DEFAULT 'pending', -- pending, paid, failed, cancelled
  zarinpal_ref_id VARCHAR(255), -- Zarinpal reference ID (after verification)
  metadata JSONB, -- Additional payment metadata (optional)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for payments
CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_authority ON payments(zarinpal_authority);
CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- Rewrites table: stores ad rewrite history (optional, for analytics)
CREATE TABLE IF NOT EXISTS rewrites (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ad_id VARCHAR(255) NOT NULL, -- Divar ad ID/token
  original_title TEXT,
  rewritten_title TEXT,
  original_description TEXT,
  rewritten_description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for rewrites
CREATE INDEX IF NOT EXISTS idx_rewrites_user_id ON rewrites(user_id);
CREATE INDEX IF NOT EXISTS idx_rewrites_ad_id ON rewrites(ad_id);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers to auto-update updated_at
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_users_updated_at') THEN
    CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_payments_updated_at') THEN
    CREATE TRIGGER update_payments_updated_at
    BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

