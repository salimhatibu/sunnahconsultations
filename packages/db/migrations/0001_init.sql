-- Money is integer pence (GBP). Times are ISO-8601 UTC strings written by the application.

CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE customer (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password_hash TEXT NOT NULL,
  email_verified_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE customer_session (
  token_hash TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE INDEX customer_session_customer ON customer_session(customer_id);
CREATE TABLE email_token (
  token_hash TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES customer(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify','reset')), expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX email_token_customer ON email_token(customer_id, purpose, created_at);

-- A book is sold to read online, as a printed copy, or both.
CREATE TABLE book (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', pages INTEGER, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  is_sample INTEGER NOT NULL DEFAULT 0,
  cover_key TEXT, cover_colour TEXT NOT NULL DEFAULT '#691e32', panel_colour TEXT NOT NULL DEFAULT '#efe2d9', cover_art TEXT,
  digital_enabled INTEGER NOT NULL DEFAULT 1, digital_price INTEGER CHECK (digital_price IS NULL OR digital_price >= 0), pdf_key TEXT,
  print_enabled INTEGER NOT NULL DEFAULT 0, print_price INTEGER CHECK (print_price IS NULL OR print_price >= 0),
  print_supply TEXT NOT NULL DEFAULT 'stock' CHECK (print_supply IN ('stock','lulu')),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  lulu_package_id TEXT, lulu_cover_key TEXT, lulu_interior_key TEXT,
  sort INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE shipping_zone (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, countries TEXT NOT NULL, first_item INTEGER NOT NULL CHECK (first_item >= 0),
  extra_item INTEGER NOT NULL DEFAULT 0 CHECK (extra_item >= 0), active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE cart (id TEXT PRIMARY KEY, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE cart_item (
  cart_id TEXT NOT NULL REFERENCES cart(id) ON DELETE CASCADE, book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('digital','print')), quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 20),
  PRIMARY KEY (cart_id, book_id, format)
);

-- Every charge is recorded here before Stripe is asked for it. `snapshot` is what the customer agreed to pay for.
CREATE TABLE payment (
  id TEXT PRIMARY KEY, purpose TEXT NOT NULL CHECK (purpose IN ('books','session','class')), ref_id TEXT NOT NULL,
  intent_id TEXT UNIQUE, customer_id TEXT REFERENCES customer(id), email TEXT NOT NULL, name TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount > 0), currency TEXT NOT NULL DEFAULT 'gbp', snapshot TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','cancelled','partially_refunded','refunded')),
  refunded_amount INTEGER NOT NULL DEFAULT 0, refund_due INTEGER NOT NULL DEFAULT 0, refund_reason TEXT,
  problem TEXT, created_at TEXT NOT NULL, paid_at TEXT
);
CREATE INDEX payment_ref ON payment(purpose, ref_id);
CREATE INDEX payment_paid ON payment(paid_at);
CREATE TABLE refund (
  id TEXT PRIMARY KEY, payment_id TEXT NOT NULL REFERENCES payment(id), amount INTEGER NOT NULL,
  status TEXT NOT NULL, reason TEXT, created_at TEXT NOT NULL
);
CREATE INDEX refund_payment ON refund(payment_id);
CREATE INDEX refund_created ON refund(created_at);
CREATE TABLE webhook_event (id TEXT PRIMARY KEY, source TEXT NOT NULL, type TEXT NOT NULL, received_at TEXT NOT NULL);

CREATE TABLE customer_order (
  id TEXT PRIMARY KEY, number INTEGER NOT NULL UNIQUE, payment_id TEXT NOT NULL UNIQUE REFERENCES payment(id),
  customer_id TEXT NOT NULL REFERENCES customer(id), email TEXT NOT NULL, name TEXT NOT NULL,
  subtotal INTEGER NOT NULL, shipping INTEGER NOT NULL, total INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','partially_refunded','refunded')),
  -- 'none' means nothing to post.
  fulfilment TEXT NOT NULL DEFAULT 'none' CHECK (fulfilment IN ('none','unfulfilled','printing','shipped','delivered','cancelled')),
  address TEXT, carrier TEXT, tracking TEXT, shipped_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX customer_order_customer ON customer_order(customer_id);
CREATE INDEX customer_order_created ON customer_order(created_at);
CREATE TABLE order_item (
  order_id TEXT NOT NULL REFERENCES customer_order(id) ON DELETE CASCADE, book_id TEXT NOT NULL REFERENCES book(id),
  format TEXT NOT NULL CHECK (format IN ('digital','print')), title TEXT NOT NULL, unit_price INTEGER NOT NULL,
  quantity INTEGER NOT NULL, supply TEXT, short INTEGER NOT NULL DEFAULT 0, revoked_at TEXT, PRIMARY KEY (order_id, book_id, format)
);
CREATE INDEX order_item_book ON order_item(book_id);
CREATE TABLE print_job (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL UNIQUE REFERENCES customer_order(id), lulu_id INTEGER UNIQUE,
  status TEXT NOT NULL, message TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE reading_progress (
  customer_id TEXT NOT NULL REFERENCES customer(id) ON DELETE CASCADE, book_id TEXT NOT NULL REFERENCES book(id) ON DELETE CASCADE,
  page INTEGER NOT NULL DEFAULT 1, percent INTEGER NOT NULL DEFAULT 0, bookmarks TEXT NOT NULL DEFAULT '[]', updated_at TEXT NOT NULL,
  PRIMARY KEY (customer_id, book_id)
);

-- Counselling. weekday 0 = Sunday; start_min is minutes after midnight, UK time.
CREATE TABLE availability_rule (weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6), start_min INTEGER NOT NULL CHECK (start_min BETWEEN 0 AND 1439), PRIMARY KEY (weekday, start_min));
CREATE TABLE availability_block (id TEXT PRIMARY KEY, first_day TEXT NOT NULL, last_day TEXT NOT NULL, note TEXT NOT NULL DEFAULT '');
CREATE TABLE booking (
  id TEXT PRIMARY KEY, attendance TEXT NOT NULL CHECK (attendance IN ('individual','couple')), name TEXT NOT NULL, email TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Europe/London', starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, blocked_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'held' CHECK (status IN ('held','pending','confirmed','completed','declined','cancelled','expired')),
  hold_expires_at TEXT, price INTEGER NOT NULL, payment_id TEXT REFERENCES payment(id), join_token TEXT NOT NULL UNIQUE,
  meeting_id TEXT, admin_note TEXT NOT NULL DEFAULT '', reminded_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX booking_start ON booking(starts_at, status);

CREATE TABLE live_class (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  poster_key TEXT, starts_at TEXT, duration_min INTEGER NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','announced','scheduled','live','ended','cancelled')),
  access TEXT NOT NULL DEFAULT 'open' CHECK (access IN ('open','closed')), seat_limit INTEGER, price INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
  email_on_publish INTEGER NOT NULL DEFAULT 0, remind INTEGER NOT NULL DEFAULT 1, announced_at TEXT, reminded_at TEXT, is_sample INTEGER NOT NULL DEFAULT 0,
  meeting_id TEXT, rtk_recording_id TEXT, started_at TEXT, ended_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE class_registration (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES live_class(id), name TEXT NOT NULL, email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('held','registered','expired','cancelled')), hold_expires_at TEXT, price INTEGER NOT NULL DEFAULT 0,
  payment_id TEXT REFERENCES payment(id), join_token TEXT NOT NULL UNIQUE, joined_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX class_registration_class ON class_registration(class_id, status);
CREATE UNIQUE INDEX class_registration_once ON class_registration(class_id, email) WHERE status = 'registered';
CREATE TABLE class_question (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES live_class(id), registration_id TEXT NOT NULL REFERENCES class_registration(id),
  name TEXT NOT NULL, body TEXT NOT NULL, answered_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX class_question_class ON class_question(class_id, created_at);

CREATE TABLE recording (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT '',
  stream_uid TEXT UNIQUE, stream_status TEXT NOT NULL DEFAULT 'none' CHECK (stream_status IN ('none','uploading','processing','ready','error')),
  duration_s INTEGER, thumb_key TEXT, art TEXT, visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public','unlisted','attendees')),
  in_library INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')), is_sample INTEGER NOT NULL DEFAULT 0,
  class_id TEXT REFERENCES live_class(id), sort INTEGER NOT NULL DEFAULT 0, published_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE recording_chapter (recording_id TEXT NOT NULL REFERENCES recording(id) ON DELETE CASCADE, start_s INTEGER NOT NULL, title TEXT NOT NULL, PRIMARY KEY (recording_id, start_s));

CREATE TABLE subscriber (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'website',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','unsubscribed')),
  confirm_hash TEXT, unsubscribe_token TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, confirmed_at TEXT, unsubscribed_at TEXT
);
CREATE TABLE campaign (
  id TEXT PRIMARY KEY, subject TEXT NOT NULL, preview TEXT NOT NULL DEFAULT '', body_html TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sending','sent')), send_at TEXT, sent_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

-- Every message, queued before it is sent. dedupe_key stops the same event emailing twice.
CREATE TABLE email_log (
  id TEXT PRIMARY KEY, dedupe_key TEXT UNIQUE, kind TEXT NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL, html TEXT, text TEXT,
  headers TEXT, campaign_id TEXT REFERENCES campaign(id), status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','logged','failed')),
  attempts INTEGER NOT NULL DEFAULT 0, claimed_at TEXT, provider_id TEXT, error TEXT, opened_at TEXT, created_at TEXT NOT NULL, sent_at TEXT
);
CREATE INDEX email_log_status ON email_log(status, created_at);
CREATE INDEX email_log_campaign ON email_log(campaign_id);
CREATE INDEX email_log_provider ON email_log(provider_id);

CREATE TABLE faq (id TEXT PRIMARY KEY, question TEXT NOT NULL, answer TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE audit_log (id TEXT PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE INDEX audit_log_created ON audit_log(created_at);
CREATE TABLE rate_limit (key TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (key, window_start));
