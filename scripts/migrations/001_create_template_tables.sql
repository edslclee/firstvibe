-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) UNIQUE NOT NULL,
  role VARCHAR(50) NOT NULL,
  status VARCHAR(50) DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

-- Create roles table
CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  description TEXT
);

-- Insert default roles
INSERT INTO roles (code, name, description) VALUES
  ('analyst', 'Analyst', 'Can manage templates and process documents'),
  ('curator', 'Data Curator', 'Can manage datasets and quality tags'),
  ('leader', 'Team Leader', 'Can view dashboards and reports'),
  ('operator', 'System Operator', 'Can manage users and system settings');

-- Create audit_logs table
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  action VARCHAR(100) NOT NULL,
  target_type VARCHAR(50),
  target_id VARCHAR(255),
  payload_json JSONB,
  ip VARCHAR(45),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create templates table
CREATE TABLE IF NOT EXISTS templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  base_width_px INTEGER NOT NULL,
  base_height_px INTEGER NOT NULL,
  base_dpi INTEGER DEFAULT 300,
  base_format VARCHAR(50) NOT NULL,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  is_active BOOLEAN DEFAULT true
);

-- Create template_versions table
CREATE TABLE IF NOT EXISTS template_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID REFERENCES templates(id) ON DELETE CASCADE,
  version VARCHAR(50) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  mapping_strategy VARCHAR(50) DEFAULT 'coordinate',
  field_count INTEGER DEFAULT 0,
  alignment_hint TEXT,
  UNIQUE(template_id, version)
);

-- Create template_fields table
CREATE TABLE IF NOT EXISTS template_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_version_id UUID REFERENCES template_versions(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  label VARCHAR(255) NOT NULL,
  type VARCHAR(50) NOT NULL,
  required BOOLEAN DEFAULT false,
  page_index INTEGER DEFAULT 0,
  bbox_norm_x DECIMAL(5,4) NOT NULL CHECK (bbox_norm_x >= 0 AND bbox_norm_x <= 1),
  bbox_norm_y DECIMAL(5,4) NOT NULL CHECK (bbox_norm_y >= 0 AND bbox_norm_y <= 1),
  bbox_norm_w DECIMAL(5,4) NOT NULL CHECK (bbox_norm_w > 0 AND bbox_norm_w <= 1),
  bbox_norm_h DECIMAL(5,4) NOT NULL CHECK (bbox_norm_h > 0 AND bbox_norm_h <= 1),
  regex VARCHAR(500),
  min_length INTEGER,
  max_length INTEGER,
  enum_values_json JSONB,
  hint TEXT,
  priority INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes
CREATE INDEX idx_templates_name ON templates(name);
CREATE INDEX idx_templates_created_by ON templates(created_by);
CREATE INDEX idx_template_versions_template_id ON template_versions(template_id);
CREATE INDEX idx_template_fields_version_id ON template_fields(template_version_id);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- Create storage buckets (for Supabase Storage)
-- Note: These need to be created via Supabase Dashboard or API
-- INSERT INTO storage.buckets (id, name, public) VALUES
--   ('templates', 'templates', false),
--   ('documents', 'documents', false),
--   ('crops', 'crops', false),
--   ('exports', 'exports', false);