CREATE TABLE IF NOT EXISTS articles (slug TEXT PRIMARY KEY,title TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL,created TEXT NOT NULL,published TEXT,slot TEXT UNIQUE,words INTEGER NOT NULL,source_urls TEXT NOT NULL,topic TEXT UNIQUE,body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS article_publication ON articles(published);
CREATE INDEX IF NOT EXISTS article_inventory ON articles(published,kind,created);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_day ON attempts(day);
CREATE TABLE IF NOT EXISTS scheduler_state(name TEXT PRIMARY KEY,value TEXT NOT NULL);

-- Drafts manually quarantined after a failed editorial source check.
CREATE TABLE IF NOT EXISTS rejected_drafts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, topic TEXT NOT NULL, source_urls TEXT NOT NULL, body TEXT NOT NULL, rejected_at TEXT NOT NULL, reason TEXT NOT NULL);
