ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'pending'
    CHECK (role IN ('pending', 'employee', 'admin'));

ALTER TABLE documents ADD COLUMN IF NOT EXISTS company_visible BOOLEAN NOT NULL DEFAULT FALSE;
