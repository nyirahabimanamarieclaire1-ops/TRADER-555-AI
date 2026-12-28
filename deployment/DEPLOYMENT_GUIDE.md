# TRADER 555 AI — Deployment, Backup & Monitoring Guide

## Production Stack
- **Web App & API Server**: Node.js 22 + Express + WebSocket (`server.ts`, port 3000)
- **Active Preview Database**: Firebase Firestore (`ai-studio-3d608347-f47d-4c7f-bb42-8b0abbb78e00`) with hardened security rules (`firestore.rules`)
- **External Self-Hosted Database Migration**: PostgreSQL 16 schema included at `deployment/postgres_schema.sql`
- **Cache & Queue**: Redis 7 (`deployment/docker-compose.yml`)

## Required Secrets
- `GEMINI_API_KEY`: Server-side Gemini API key (configured via Secrets manager; never exposed to browser)
- `CREDENTIAL_ENCRYPTION_KEY`: 32-byte key used for AES-256-GCM encryption of broker sandbox credentials
- `ALLOWED_ORIGINS`: Comma-separated allowlist of HTTPS origins for CORS

## Database Backups
- **Firestore**: Enable scheduled exports via `gcloud firestore export gs://<bucket-name>/backups/$(date +%Y-%m-%d)`.
- **PostgreSQL (external)**: Run daily `pg_dump -Fc -U trader555_app trader555 > backup_$(date +%Y%m%d).dump` and verify restore weekly onto a staging instance.

## Monitoring & Alerts
- Poll `GET /api/v1/system/health` every 30s for uptime, provider connectivity, worker loop status, and WebSocket connection count.
- All structured logs are emitted as JSON with secret keys automatically redacted (`[REDACTED]`).
