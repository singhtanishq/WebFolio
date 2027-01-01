CREATE TABLE IF NOT EXISTS articles (slug TEXT PRIMARY KEY,title TEXT NOT NULL COLLATE NOCASE UNIQUE,description TEXT NOT NULL,category TEXT NOT NULL,kind TEXT NOT NULL,created TEXT NOT NULL,published TEXT,slot TEXT UNIQUE,words INTEGER NOT NULL,source_urls TEXT NOT NULL,topic TEXT UNIQUE,body TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS article_publication ON articles(published);
CREATE INDEX IF NOT EXISTS article_inventory ON articles(published,kind,created);
CREATE TABLE IF NOT EXISTS attempts(id TEXT PRIMARY KEY,day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS attempts_day ON attempts(day);
CREATE TABLE IF NOT EXISTS scheduler_state(name TEXT PRIMARY KEY,value TEXT NOT NULL);

-- Drafts manually quarantined after a failed editorial source check.
CREATE TABLE IF NOT EXISTS rejected_drafts (slug TEXT PRIMARY KEY, title TEXT NOT NULL, topic TEXT NOT NULL, source_urls TEXT NOT NULL, body TEXT NOT NULL, rejected_at TEXT NOT NULL, reason TEXT NOT NULL);

-- Image metadata and bounded retry queue. Image bytes never enter D1 or KV.
CREATE TABLE IF NOT EXISTS blog_covers (slug TEXT PRIMARY KEY REFERENCES articles(slug),bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 70000),created TEXT NOT NULL,version INTEGER NOT NULL DEFAULT 2);
CREATE TABLE IF NOT EXISTS cover_attempts (slug TEXT PRIMARY KEY REFERENCES articles(slug),attempted TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cover_daily_attempts (id TEXT PRIMARY KEY,day TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS cover_daily_day ON cover_daily_attempts(day);

CREATE TABLE IF NOT EXISTS article_revisions AS SELECT *,CAST(NULL AS TEXT) AS saved_at,CAST(NULL AS TEXT) AS reason FROM articles WHERE 0;
CREATE UNIQUE INDEX IF NOT EXISTS revision_keys ON article_revisions(slug,saved_at);

CREATE TABLE IF NOT EXISTS article_quality(slug TEXT PRIMARY KEY,checked TEXT,modified TEXT,score INTEGER,fingerprint TEXT,details TEXT);
CREATE TABLE IF NOT EXISTS source_health(url TEXT PRIMARY KEY,checked TEXT,status INTEGER,digest TEXT,review INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS editorial_log(id INTEGER PRIMARY KEY,created TEXT,kind TEXT,detail TEXT);
CREATE TABLE IF NOT EXISTS article_updates(slug TEXT PRIMARY KEY,due TEXT,reason TEXT);
CREATE TABLE IF NOT EXISTS article_evidence(slug TEXT PRIMARY KEY,refs TEXT);
CREATE TABLE IF NOT EXISTS topic_candidates(topic TEXT PRIMARY KEY,seen TEXT,category TEXT,state TEXT);



-- Bound long-lived metadata queries to the relevant time windows.
CREATE INDEX IF NOT EXISTS articles_created_idx ON articles(created);
CREATE INDEX IF NOT EXISTS article_quality_checked_idx ON article_quality(checked);
CREATE INDEX IF NOT EXISTS article_updates_due_idx ON article_updates(due);
CREATE INDEX IF NOT EXISTS rejected_drafts_rejected_idx ON rejected_drafts(rejected_at);
