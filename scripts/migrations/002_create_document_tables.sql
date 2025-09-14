-- Create documents table
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_filename VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  page_count INTEGER DEFAULT 1,
  status VARCHAR(50) DEFAULT 'uploaded',
  uploaded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  template_version_id UUID REFERENCES template_versions(id),
  processing_notes TEXT
);

-- Create document_pages table
CREATE TABLE IF NOT EXISTS document_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  page_index INTEGER NOT NULL,
  width_px INTEGER NOT NULL,
  height_px INTEGER NOT NULL,
  dpi INTEGER DEFAULT 300,
  image_path VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(document_id, page_index)
);

-- Create extraction_jobs table
CREATE TABLE IF NOT EXISTS extraction_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  template_version_id UUID REFERENCES template_versions(id),
  status VARCHAR(50) DEFAULT 'pending',
  engine_version VARCHAR(50) DEFAULT '1.0.0',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  total_ms INTEGER,
  error_code VARCHAR(100)
);

-- Create extraction_fields table
CREATE TABLE IF NOT EXISTS extraction_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  extraction_job_id UUID REFERENCES extraction_jobs(id) ON DELETE CASCADE,
  template_field_id UUID REFERENCES template_fields(id),
  page_index INTEGER NOT NULL,
  bbox_abs_x INTEGER NOT NULL,
  bbox_abs_y INTEGER NOT NULL,
  bbox_abs_w INTEGER NOT NULL,
  bbox_abs_h INTEGER NOT NULL,
  raw_text TEXT,
  normalized_text TEXT,
  confidence DECIMAL(5,4) CHECK (confidence >= 0 AND confidence <= 1),
  is_valid BOOLEAN DEFAULT false,
  validation_errors_json JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create corrections table
CREATE TABLE IF NOT EXISTS corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  extraction_field_id UUID REFERENCES extraction_fields(id) ON DELETE CASCADE,
  old_value TEXT,
  new_value TEXT NOT NULL,
  corrected_by UUID REFERENCES users(id),
  corrected_at TIMESTAMPTZ DEFAULT NOW(),
  reason TEXT,
  validation_passed BOOLEAN DEFAULT true
);

-- Create quality_tags table
CREATE TABLE IF NOT EXISTS quality_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) UNIQUE NOT NULL,
  label VARCHAR(100) NOT NULL
);

-- Insert default quality tags
INSERT INTO quality_tags (code, label) VALUES
  ('low_quality', 'Low Quality'),
  ('skewed', 'Skewed'),
  ('handwritten', 'Handwritten'),
  ('printed', 'Printed'),
  ('mixed', 'Mixed (Handwritten + Printed)'),
  ('blurred', 'Blurred'),
  ('dark', 'Dark/Low Contrast'),
  ('cropped', 'Cropped/Incomplete');

-- Create document_quality_tags junction table
CREATE TABLE IF NOT EXISTS document_quality_tags (
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  tag_id UUID REFERENCES quality_tags(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (document_id, tag_id)
);

-- Create datasets table
CREATE TABLE IF NOT EXISTS datasets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  status VARCHAR(50) DEFAULT 'active',
  goal TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  round_id UUID
);

-- Create dataset_documents junction table
CREATE TABLE IF NOT EXISTS dataset_documents (
  dataset_id UUID REFERENCES datasets(id) ON DELETE CASCADE,
  document_id UUID REFERENCES documents(id) ON DELETE CASCADE,
  added_by UUID REFERENCES users(id),
  added_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (dataset_id, document_id)
);

-- Create rounds table
CREATE TABLE IF NOT EXISTS rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  goal TEXT,
  status VARCHAR(50) DEFAULT 'preparing',
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  baseline_metrics_json JSONB,
  post_metrics_json JSONB
);

-- Create exports table
CREATE TABLE IF NOT EXISTS exports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  format VARCHAR(50) NOT NULL,
  filter_json JSONB,
  file_path VARCHAR(500),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  status VARCHAR(50) DEFAULT 'pending'
);

-- Create indexes
CREATE INDEX idx_documents_status ON documents(status);
CREATE INDEX idx_documents_uploaded_by ON documents(uploaded_by);
CREATE INDEX idx_documents_created_at ON documents(created_at);
CREATE INDEX idx_document_pages_document_id ON document_pages(document_id);
CREATE INDEX idx_extraction_jobs_document_id ON extraction_jobs(document_id);
CREATE INDEX idx_extraction_jobs_template_version_id ON extraction_jobs(template_version_id);
CREATE INDEX idx_extraction_jobs_status ON extraction_jobs(status);
CREATE INDEX idx_extraction_fields_job_id ON extraction_fields(extraction_job_id);
CREATE INDEX idx_extraction_fields_template_field_id ON extraction_fields(template_field_id);
CREATE INDEX idx_corrections_extraction_field_id ON corrections(extraction_field_id);
CREATE INDEX idx_datasets_status ON datasets(status);
CREATE INDEX idx_rounds_status ON rounds(status);