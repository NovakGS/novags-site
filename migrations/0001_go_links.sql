-- Saved /go/<slug> file links.
--
-- The address and the label live in NOVAK_DB, not in the site repo. Do not add
-- INSERT rows to this file. Built-in slugs in functions/_lib/go-links.js are unchanged.
--
-- This repo creates D1 tables with CREATE TABLE IF NOT EXISTS inside the Pages
-- function that uses them (go_clicks, events, qr_scans). functions/_lib/go-links.js
-- runs the statement below on first use, so deploying the function creates the table.
-- Running this file yourself is optional and safe to repeat. Nothing in the repo
-- applies this file to production on its own.
--
-- Add a link (keep the real address out of git).
-- slug: lowercase letter or number, then lowercase letters, numbers, or hyphens, 1 to 41 characters.
-- target_url: https only. label: shown on the admin page, never on the public redirect.
-- created_at: milliseconds. active: 1 on, 0 off.
--
--   INSERT INTO go_links (slug, target_url, label, created_at, active)
--   VALUES (
--     'your-slug',
--     'https://example.com/private-file',
--     'Label for the admin list only',
--     CAST(strftime('%s','now') AS INTEGER) * 1000,
--     1
--   );
--
-- Turn a link off. Visitors then get the homepage, the same empty redirect as an
-- unknown slug. The row stays, so the admin list can still show the label.
--
--   UPDATE go_links SET active = 0 WHERE slug = 'your-slug';
--
-- Turn it back on:
--
--   UPDATE go_links SET active = 1 WHERE slug = 'your-slug';

CREATE TABLE IF NOT EXISTS go_links (
  slug TEXT PRIMARY KEY,
  target_url TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
