# Kasralainy Surgical Competency eLogbook & Assessment System

A self-hosted, Dockerized, JSON-driven multi-specialty surgical residency eLogbook and workplace-based assessment platform built for **Kasralainy Faculty of Medicine, Cairo University**.

---

## Key Features

- **100% Self-Hosted & Offline-Ready (Egyptian Law 151/2020):** Zero cloud dependencies, zero analytics, zero external CDNs. Typography (`@fontsource/inter`, `@fontsource/jetbrains-mono`) and icons (`lucide-react`) are bundled locally.
- **Unrestricted Institutional Access:** Trainees, consultants, and department chairmen can securely log in and work from any network (hospital, campus, mobile, or home) where the Cairo University or Ministry HTTPS endpoint is reachable.
- **Configurable Ticket Visibility Policy:** Full `hospital_ticket_number` visibility is enabled by default for authenticated clinical staff, with optional global API & CSV masking controlled by the `REDACT_HOSPITAL_TICKETS` environment flag.
- **JSON-Driven Multi-Specialty Engine (`/packs/*.json`):** Zero hardcoded procedures or steps. Ships with `vascular_surgery.json` and `pediatric_surgery.json`, plus a Chairman UI Pack Manager with Zod validation, `.json` download/upload, and instant hot-reload (no container restart).
- **Immutable PostgreSQL 16 Snapshots:** Relational metadata paired with `JSONB` snapshots (`submitted_snapshot` and `evaluated_snapshot`) protected by a database immutability trigger so historical evaluations remain intact even if specialty packs evolve.
- **Role-Based Clinical Workflows:**
  - **Trainee:** Mobile-first OR/CathLab thumb-tap logger (`O / A / S / I`), difficulty/complication chips, and step-by-step mastery matrix.
  - **Consultant:** 1-tap `"Approve All As Submitted"`, inline per-step competency overrides with feedback, and Monthly CBD & Short Presentation Grader (`Section A` + `Section B` + Global Entrustability `0–3`).
  - **Chairman / Admin:** Cohort overview, exam eligibility tracking, CSV & PDF report exports, and Specialty JSON Pack Manager.

---

## Quick Start on macOS

### Prerequisites
- Docker Desktop for Mac (with `docker compose`)

### Launch Commands

```bash
# 1. Copy environment template
cp .env.example .env

# 2. Build and start PostgreSQL 16, Backend API, Frontend, and Nginx
docker compose up --build
```

Once healthy, open:
**http://localhost:8080**

> `AUTO_MIGRATE=true` and `SEED_DEMO_DATA=true` are enabled by default in `.env.example`, so SQL migrations (`001_init.sql`) and all Kasralainy demo accounts, sample operations, and CBD evaluations load automatically on first startup.

To stop and reset database state cleanly:

```bash
docker compose down -v
```

---

## Demo Login Credentials

All demo accounts share the default development password **`Kasralainy2026!`** (configurable via `DEMO_USER_PASSWORD` in `.env`). One-click demo login presets are shown on the sign-in screen when `APP_ENV=development`.

| Role | Email | Password | Specialty |
| :--- | :--- | :--- | :--- |
| **Trainee (Primary)** | `trainee@kasralainy.edu.eg` | `Kasralainy2026!` | Vascular & Endovascular Surgery |
| **Trainee (Senior)** | `trainee2@kasralainy.edu.eg` | `Kasralainy2026!` | Vascular & Endovascular Surgery |
| **Consultant** | `consultant@kasralainy.edu.eg` | `Kasralainy2026!` | Vascular & Endovascular Surgery |
| **Chairman / Admin** | `chairman@kasralainy.edu.eg` | `Kasralainy2026!` | Cohort-Wide + Pack Manager |
| **Trainee (Pediatric)** | `peds.trainee@kasralainy.edu.eg` | `Kasralainy2026!` | Pediatric Surgery |
| **Consultant (Pediatric)** | `peds.consultant@kasralainy.edu.eg` | `Kasralainy2026!` | Pediatric Surgery |

---

## Institutional Deployment (Cairo University / Ministry Ubuntu Server)

### 1. Prepare Production `.env`

```bash
cp .env.example .env
```

Generate strong secrets (`openssl rand -hex 32`) and update `.env`:

```env
APP_ENV=production
BIND_ADDRESS=127.0.0.1
APP_PORT=8080

POSTGRES_DB=kasralainy_elogbook
POSTGRES_USER=kasralainy_app
POSTGRES_PASSWORD=<strong-random-db-password>

JWT_SECRET=<openssl-rand-hex-64>
JWT_EXPIRES_IN=12h
COOKIE_SECURE=true
CORS_ORIGIN=https://elogbook.medicine.cu.edu.eg
TRUST_PROXY_HOPS=2

# Keep false for normal institutional clinical access; set true to mask
# hospital_ticket_number across API reads and CSV exports.
REDACT_HOSPITAL_TICKETS=false

AUTO_MIGRATE=true
SEED_DEMO_DATA=false
```

> **Note:** Binding `BIND_ADDRESS=127.0.0.1` ensures the container stack is only reachable through the host HTTPS reverse proxy, while `TRUST_PROXY_HOPS=2` and `COOKIE_SECURE=true` preserve client IP forwarding and secure HTTP-only cookies behind TLS.

### 2. Start the Container Stack

```bash
docker compose up -d --build
```

### 3. Host HTTPS Reverse Proxy (`*.medicine.cu.edu.eg` / Ministry Domain)

Configure the Ubuntu host Nginx edge server to terminate TLS (using your Cairo University / Ministry SSL certificate or Certbot), enforce HTTPS, and proxy traffic to `127.0.0.1:8080`:

```nginx
server {
    listen 80;
    server_name elogbook.medicine.cu.edu.eg;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name elogbook.medicine.cu.edu.eg;

    ssl_certificate     /etc/ssl/certs/elogbook.medicine.cu.edu.eg.fullchain.pem;
    ssl_certificate_key /etc/ssl/private/elogbook.medicine.cu.edu.eg.key;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:SSL:10m;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    client_max_body_size 5m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 60s;
    }
}
```

Ensure host firewall rules permit only `22/tcp` (restricted to admin/VPN IPs), `80/tcp`, and `443/tcp`:

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

### 4. Scheduled Automated PostgreSQL Backups & Recovery

Create a daily backup script `/usr/local/bin/backup-kasralainy-elogbook.sh` that dumps PostgreSQL 16, backs up custom `/packs/*.json` files, and prunes backups older than 30 days:

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/kasralainy-elogbook"
APP_DIR="/opt/kasralainy-elogbook"
STAMP="$(date +%F_%H%M)"

mkdir -p "$BACKUP_DIR"

# Dump database cleanly inside compressed archive
docker exec kasralainy_postgres pg_dump \
  -U kasralainy_app \
  --format=custom \
  kasralainy_elogbook > "$BACKUP_DIR/db_${STAMP}.dump"

# Archive mounted specialty JSON packs
tar -czf "$BACKUP_DIR/packs_${STAMP}.tar.gz" -C "$APP_DIR" packs

# Retain 30 days locally
find "$BACKUP_DIR" -type f -mtime +30 -delete
```

Schedule it daily at 02:00 AM via root crontab (`sudo crontab -e`):

```cron
0 2 * * * /usr/local/bin/backup-kasralainy-elogbook.sh >> /var/log/kasralainy-backup.log 2>&1
```

Replicate `/var/backups/kasralainy-elogbook` to off-server institutional NAS/backup storage (`rsync` or ministry backup agent). To restore from a `.dump` archive:

```bash
cat /var/backups/kasralainy-elogbook/db_2026-12-09_0200.dump | \
  docker exec -i kasralainy_postgres pg_restore -U kasralainy_app -d kasralainy_elogbook --clean --if-exists
```

---

## Project Structure

```text
.
├── .env.example
├── docker-compose.yml
├── packs/
│   ├── vascular_surgery.json
│   └── pediatric_surgery.json
├── nginx/
│   ├── Dockerfile
│   └── nginx.conf
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   ├── tsconfig.json
│   ├── tests/core.test.ts
│   └── src/
│       ├── index.ts
│       ├── config/env.ts
│       ├── db/
│       │   ├── migrations/001_init.sql
│       │   ├── migrate.ts
│       │   ├── pool.ts
│       │   └── seed.ts
│       ├── middleware/
│       │   ├── auth.ts
│       │   └── privacyPolicy.ts
│       ├── packs/
│       │   ├── schema.ts
│       │   └── packManager.ts
│       ├── routes/
│       │   ├── admin.ts
│       │   ├── auth.ts
│       │   ├── cbd.ts
│       │   ├── operations.ts
│       │   ├── packs.ts
│       │   └── users.ts
│       └── utils/
│           ├── asyncHandler.ts
│           ├── crypto.ts
│           ├── pdfReport.ts
│           └── redaction.ts
└── frontend/
    ├── Dockerfile
    ├── nginx.frontend.conf
    ├── package.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── context/AuthContext.tsx
        ├── components/
        └── pages/
```
