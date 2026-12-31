-- Reviews of books, shown once approved.
CREATE TABLE review (
  id TEXT PRIMARY KEY, book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE, customer_id TEXT NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL, rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5), title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, photo_key TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')), created_at TEXT NOT NULL
);
CREATE INDEX review_book ON review(book_id, status);
CREATE UNIQUE INDEX review_once ON review(book_id, customer_id) WHERE status <> 'rejected';

-- Discount codes, and offers that apply on their own. `value` is a percentage, or pence.
CREATE TABLE promotion (
  id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE, description TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL CHECK (type IN ('percentage','fixed','free_shipping')), value INTEGER NOT NULL DEFAULT 0, min_subtotal INTEGER,
  starts_at TEXT, ends_at TEXT, usage_limit INTEGER, used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, automatic INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
ALTER TABLE cart ADD COLUMN promotion_code TEXT;
ALTER TABLE customer_order ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE customer_order ADD COLUMN promotion_code TEXT;

-- A book given without a payment, because a discount took the whole price off.
CREATE TABLE book_grant (
  customer_id TEXT NOT NULL REFERENCES customer(id) ON DELETE CASCADE, book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE,
  promotion_code TEXT, created_at TEXT NOT NULL, PRIMARY KEY (customer_id, book_id)
);
