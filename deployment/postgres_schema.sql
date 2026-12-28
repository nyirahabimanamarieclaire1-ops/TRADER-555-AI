-- TRADER 555 AI — Production Normalized PostgreSQL 16 Schema (Reference Migration)
-- Note: In AI Studio preview, Firestore is provisioned due to Cloud SQL quota limits.
-- Use this schema when deploying externally to dedicated managed PostgreSQL.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Authentication & RBAC
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  display_name TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED')),
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  jurisdiction TEXT,
  risk_disclosure_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE CHECK (name IN ('SUPER_ADMIN','ADMIN','USER','READ_ONLY'))
);

CREATE TABLE permissions (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE
);

CREATE TABLE user_roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id INT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);

-- Market Data
CREATE TABLE market_categories (
  code TEXT PRIMARY KEY CHECK (code IN ('FOREX','CRYPTO','STOCKS','COMMODITIES','INDICES')),
  display_name TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE instruments (
  symbol TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category_code TEXT NOT NULL REFERENCES market_categories(code),
  instrument_type TEXT NOT NULL,
  currency TEXT NOT NULL,
  decimals INT NOT NULL,
  contract_size NUMERIC(24,8) NOT NULL,
  min_qty NUMERIC(24,8) NOT NULL,
  base_spread_bps NUMERIC(10,4) NOT NULL,
  commission_bps NUMERIC(10,4) NOT NULL,
  tradable_proxy TEXT
);

CREATE TABLE market_quotes (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL REFERENCES instruments(symbol),
  provider TEXT NOT NULL,
  bid NUMERIC(24,8) NOT NULL,
  ask NUMERIC(24,8) NOT NULL,
  last_price NUMERIC(24,8) NOT NULL,
  volume NUMERIC(24,4),
  data_quality TEXT NOT NULL,
  ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_quotes_symbol_ts ON market_quotes(symbol, ts DESC);

-- Isolated Paper Trading Tables (Decimal-safe NUMERIC)
CREATE TABLE paper_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'PAPER' CHECK (environment = 'PAPER'),
  currency TEXT NOT NULL DEFAULT 'USD',
  starting_balance NUMERIC(24,8) NOT NULL,
  available_balance NUMERIC(24,8) NOT NULL,
  equity NUMERIC(24,8) NOT NULL,
  realized_pnl NUMERIC(24,8) NOT NULL DEFAULT 0,
  unrealized_pnl NUMERIC(24,8) NOT NULL DEFAULT 0,
  peak_equity NUMERIC(24,8) NOT NULL,
  max_drawdown_pct NUMERIC(10,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE paper_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  account_id UUID NOT NULL REFERENCES paper_accounts(id),
  idempotency_key TEXT NOT NULL UNIQUE,
  environment TEXT NOT NULL DEFAULT 'PAPER' CHECK (environment = 'PAPER'),
  symbol TEXT NOT NULL REFERENCES instruments(symbol),
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  order_type TEXT NOT NULL,
  quantity NUMERIC(24,8) NOT NULL CHECK (quantity > 0),
  requested_price NUMERIC(24,8),
  fill_price NUMERIC(24,8),
  stop_loss NUMERIC(24,8),
  take_profit NUMERIC(24,8),
  fee NUMERIC(24,8) NOT NULL DEFAULT 0,
  spread_cost NUMERIC(24,8) NOT NULL DEFAULT 0,
  slippage_cost NUMERIC(24,8) NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('MANUAL','AUTOMATED','HYBRID')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE paper_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  account_id UUID NOT NULL REFERENCES paper_accounts(id),
  environment TEXT NOT NULL DEFAULT 'PAPER' CHECK (environment = 'PAPER'),
  symbol TEXT NOT NULL REFERENCES instruments(symbol),
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  quantity NUMERIC(24,8) NOT NULL,
  entry_price NUMERIC(24,8) NOT NULL,
  stop_loss NUMERIC(24,8),
  take_profit NUMERIC(24,8),
  realized_pnl NUMERIC(24,8) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('OPEN','CLOSED')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

CREATE TABLE paper_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  account_id UUID NOT NULL REFERENCES paper_accounts(id),
  order_id UUID REFERENCES paper_orders(id),
  tx_type TEXT NOT NULL,
  amount NUMERIC(24,8) NOT NULL,
  balance_after NUMERIC(24,8) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Strategies, AI Signals, Risk, Bots, Backtests, Audit Logs
CREATE TABLE strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  template_type TEXT NOT NULL,
  market_category TEXT NOT NULL REFERENCES market_categories(code),
  timeframe TEXT NOT NULL,
  execution_mode TEXT NOT NULL,
  stop_loss_pct NUMERIC(8,4),
  take_profit_pct NUMERIC(8,4),
  risk_per_trade_pct NUMERIC(8,4),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  symbol TEXT NOT NULL REFERENCES instruments(symbol),
  timeframe TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('BUY','SELL','HOLD')),
  entry_price NUMERIC(24,8) NOT NULL,
  stop_loss NUMERIC(24,8),
  take_profit NUMERIC(24,8),
  confidence NUMERIC(6,2) NOT NULL,
  explanation TEXT NOT NULL,
  status TEXT NOT NULL,
  data_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE risk_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  risk_per_trade_pct NUMERIC(8,4) NOT NULL DEFAULT 0.5,
  daily_loss_limit_pct NUMERIC(8,4) NOT NULL DEFAULT 2.0,
  max_drawdown_pct NUMERIC(8,4) NOT NULL DEFAULT 5.0,
  max_concurrent_positions INT NOT NULL DEFAULT 5,
  require_stop_loss BOOLEAN NOT NULL DEFAULT TRUE,
  emergency_policy TEXT NOT NULL DEFAULT 'HOLD_EXISTING',
  emergency_level INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  action TEXT NOT NULL,
  category TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_user_ts ON audit_logs(user_id, created_at DESC);
