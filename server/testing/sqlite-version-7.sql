-- A library database as server schema version 7 wrote it; frozen, never edit.
CREATE TABLE slideshows (
    id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    document TEXT NOT NULL
  , owner TEXT, kind TEXT NOT NULL DEFAULT 'slideshow');
CREATE TABLE music (
    id TEXT PRIMARY KEY,
    content_type TEXT NOT NULL,
    uploaded_at INTEGER NOT NULL
  , owner TEXT, file_hash TEXT, size INTEGER);
CREATE TABLE music_beats (
    music_id TEXT PRIMARY KEY,
    beats TEXT NOT NULL
  );
CREATE TABLE music_loudness (
    music_id TEXT PRIMARY KEY,
    loudness TEXT NOT NULL
  );
CREATE TABLE share_links (
    slideshow_id TEXT PRIMARY KEY REFERENCES slideshows (id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  , owner TEXT, expires_at INTEGER);
CREATE TABLE picture_focus (
    asset_id TEXT PRIMARY KEY,
    detector INTEGER NOT NULL,
    focus TEXT NOT NULL,
    found_at INTEGER NOT NULL
  );
CREATE VIEW document_music_ids AS
    SELECT json_extract(je.value, '$.musicId') AS music_id
    FROM slideshows, json_each(slideshows.document, '$.slideshow.songs') AS je;
CREATE VIEW document_picture_asset_ids AS
    SELECT json_extract(je.value, '$.immichAssetId') AS asset_id
    FROM slideshows, json_each(slideshows.document, '$.slideshow.pictures') AS je;
CREATE TABLE pictures (
    slideshow_id TEXT NOT NULL REFERENCES slideshows (id) ON DELETE CASCADE,
    sha256 TEXT NOT NULL,
    bytes INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (slideshow_id, sha256)
  );
INSERT INTO slideshows (id, revision, created_at, document, kind) VALUES
  ('show-v7', 3, 1000, '{"format":"glissando-server","formatVersion":9,"slideshow":{"title":"Ordinary","createdAt":"2025-10-01T08:00:00.000Z","secondsPerPicture":5,"pictures":[{"capturedAt":"2025-09-30T10:00:00Z","width":1920,"height":1080,"fileName":"a.jpg","immichAssetId":"0b5a7c3e-1f2d-4e6a-9b8c-7d6e5f4a3b2c","colours":{"veil":"#404040","accent":"#C0C0C0"}}],"songs":[]}}', 'slideshow'),
  ('copy-v7', 2, 2000, '{"format":"glissando-server","formatVersion":9,"slideshow":{"title":"Copy","createdAt":"2025-10-01T08:00:00.000Z","secondsPerPicture":5,"pictures":[{"capturedAt":"2025-09-30T10:00:00Z","width":1920,"height":1080,"fileName":"a.jpg","storedPicture":{"sha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},"colours":{"veil":"#404040","accent":"#C0C0C0"}}],"songs":[]}}', 'linkCopy');
INSERT INTO share_links (slideshow_id, token, created_at, expires_at) VALUES
  ('show-v7', 'AAAAAAAAAAAAAAAAAAAAAA', 1500, NULL),
  ('copy-v7', 'BBBBBBBBBBBBBBBBBBBBBB', 2500, 9000);
INSERT INTO pictures (slideshow_id, sha256, bytes, created_at) VALUES ('copy-v7', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1234, 2100);
INSERT INTO music (id, content_type, uploaded_at, file_hash, size) VALUES ('music-v7', 'audio/mp4', 1200, 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', 2);
PRAGMA user_version = 7;
