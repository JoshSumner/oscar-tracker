CREATE TABLE people (
  id TEXT PRIMARY KEY,            -- lowercased name
  name TEXT NOT NULL,
  avatar TEXT,                    -- small data: URL, resized in the browser
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE watches (
  season INTEGER NOT NULL,
  person TEXT NOT NULL REFERENCES people(id),
  film TEXT NOT NULL,
  watched_at TEXT,
  PRIMARY KEY (season, person, film)
);
CREATE TABLE ratings (
  season INTEGER NOT NULL,
  person TEXT NOT NULL REFERENCES people(id),
  film TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 10),
  device TEXT NOT NULL,           -- only this device can read it back before the ceremony
  PRIMARY KEY (season, person, film)
);
CREATE TABLE platforms (
  season INTEGER NOT NULL,
  film TEXT NOT NULL,
  platform TEXT NOT NULL,
  PRIMARY KEY (season, film)
);
