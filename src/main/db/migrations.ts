/**
 * Ordered schema migrations. Each runs once inside a transaction; PRAGMA user_version tracks progress.
 * NEVER edit a shipped migration — append a new one.
 */
export interface Migration { version: number; name: string; sql: string }

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial',
    sql: `
CREATE TABLE projects (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, client TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', cover_asset_id TEXT, style TEXT NOT NULL DEFAULT '',
  archived INTEGER NOT NULL DEFAULT 0, deleted_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE spaces (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL, room_type TEXT NOT NULL, custom_type TEXT NOT NULL DEFAULT '', sort INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_spaces_project ON spaces(project_id);
CREATE TABLE boards (
  id TEXT PRIMARY KEY, space_id TEXT NOT NULL REFERENCES spaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft','Presented','Approved')),
  orientation TEXT NOT NULL DEFAULT 'portrait' CHECK (orientation IN ('portrait','landscape')),
  theme TEXT NOT NULL DEFAULT '', scene_json TEXT NOT NULL, thumb TEXT,
  deleted_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_boards_space ON boards(space_id);
CREATE TABLE board_versions (
  id TEXT PRIMARY KEY, board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
  label TEXT NOT NULL, scene_json TEXT NOT NULL, thumb TEXT, created_at TEXT NOT NULL
);
CREATE INDEX idx_versions_board ON board_versions(board_id, created_at);
CREATE TABLE assets (
  id TEXT PRIMARY KEY, segment TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', subcategory TEXT NOT NULL DEFAULT '',
  style TEXT NOT NULL DEFAULT '', name TEXT NOT NULL, code TEXT NOT NULL DEFAULT '', supplier TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '', finish TEXT NOT NULL DEFAULT '', size TEXT NOT NULL DEFAULT '', tags_json TEXT NOT NULL DEFAULT '[]',
  price REAL, file_rel TEXT NOT NULL, thumb_rel TEXT NOT NULL, sha256 TEXT, width INTEGER NOT NULL DEFAULT 0, height INTEGER NOT NULL DEFAULT 0,
  mime TEXT NOT NULL DEFAULT '', is_placeholder INTEGER NOT NULL DEFAULT 0, favorite INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0,
  last_used_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX idx_assets_sha ON assets(sha256) WHERE sha256 IS NOT NULL;
CREATE INDEX idx_assets_cat ON assets(segment, category, subcategory);
CREATE VIRTUAL TABLE assets_fts USING fts5(name, code, supplier, tags, category, style, content='', tokenize='unicode61 remove_diacritics 2');
CREATE TABLE asset_usage (
  asset_id TEXT NOT NULL, board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE, PRIMARY KEY (asset_id, board_id)
);
CREATE TABLE palettes (id TEXT PRIMARY KEY, name TEXT NOT NULL, colors_json TEXT NOT NULL, theme TEXT NOT NULL DEFAULT '', is_preset INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE brand_kit (id TEXT PRIMARY KEY, data_json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE recent_history (id TEXT PRIMARY KEY, entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, label TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL);
CREATE INDEX idx_history_at ON recent_history(at);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
`
  },
  {
    version: 2,
    name: 'asset-attrs-preview-fts',
    sql: `
ALTER TABLE assets ADD COLUMN attrs_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE assets ADD COLUMN preview_rel TEXT NOT NULL DEFAULT '';
DROP TABLE IF EXISTS assets_fts;
CREATE VIRTUAL TABLE assets_fts USING fts5(asset_id UNINDEXED, name, code, supplier, tags, category, style, tokenize='unicode61 remove_diacritics 2');
INSERT INTO assets_fts (asset_id, name, code, supplier, tags, category, style)
  SELECT id, name, code, supplier, tags_json, segment || ' ' || category || ' ' || subcategory, style FROM assets;
`
  },
  {
    version: 3,
    name: 'import-batches-custom-segments',
    sql: `
ALTER TABLE assets ADD COLUMN import_batch TEXT;
CREATE INDEX idx_assets_batch ON assets(import_batch);
CREATE TABLE import_batches (id TEXT PRIMARY KEY, label TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE custom_segments (key TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
`
  }
]

export const LATEST_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.version
