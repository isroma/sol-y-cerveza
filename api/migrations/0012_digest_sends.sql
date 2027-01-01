-- When the owner's daily digest (src/digest.ts) was last pushed: the next one counts
-- only what arrived after it (issue #675). One row. Additive: older code ignores it.
CREATE TABLE digest_sends (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  at TEXT NOT NULL -- ISO 8601 UTC
);
