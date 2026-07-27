# NTF Email Template Manager

A local web tool to browse, edit, and migrate Niural email templates across DynamoDB environments.

## Overview

The app connects directly to your AWS DynamoDB tables and provides:

- **Browse** — list, view, create, edit, and soft/hard delete templates per environment
- **Versioning** — save new revisions of a template; restore soft-deleted versions
- **Migrate** — preview and apply template migrations between environments (dev → qa → staging → prod)

Environments and their DynamoDB tables:

| Env | Table | Access |
|-----|-------|--------|
| dev | `dev-ntf-email-templates` | read/write |
| qa | `qa-ntf-email-templates` | read/write |
| staging | `staging-ntf-email-templates` | read/write |
| prod | `prod-ntf-email-templates` | **read-only** |

## Prerequisites

- Python 3.11+
- Node.js 18+
- AWS credentials with DynamoDB access to the target tables

## Setup

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e .
```

Configure AWS access by creating a `.env` file (see `.env.example`):

```bash
cp .env.example .env
```

Key variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `AWS_REGION` | `us-east-1` | AWS region where your DynamoDB tables live |
| `AWS_PROFILE` | _(unset)_ | Named AWS profile from `~/.aws/credentials`; omit to use default credential chain |

If `AWS_PROFILE` is unset, boto3 falls back to the standard credential chain (env vars, `~/.aws/credentials`, instance role, etc.).

### 2. Frontend

```bash
cd frontend
npm install
```

## Running

Start both servers in separate terminals from the project root:

```bash
# Terminal 1 — backend (http://localhost:8000)
cd backend
source .venv/bin/activate
uvicorn app.main:app --reload

# Terminal 2 — frontend (http://localhost:5173)
cd frontend
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Usage

### Browse Tab

- Select an environment from the dropdown in the header
- Click a template to view its subject, content blocks, and variables
- Use **Save as new revision** to bump the version, or **Edit in place** to mutate the current version
- Soft-delete preserves history (restorable); hard-delete is permanent

### Migrate Tab

1. Choose a **source** and **target** environment
2. Click **Preview** to see which templates are new, identical, or different
3. Choose a strategy — `keep_existing` (skip conflicts) or `replace` (overwrite)
4. Run with **Dry run** first to validate, then apply for real

## Template Structure

Each template has:

- `keyword` — unique identifier (e.g. `welcome_email`)
- `version` — semver string (e.g. `1.0.0`)
- `subject` — email subject line (supports variable interpolation)
- `blocks` — ordered list of content blocks:
  - `text` — paragraph content
  - `title` — heading content
  - `cta` — call-to-action button with text and link
  - `list` — titled bullet list
  - `conditional` — wrapper whose child blocks render only when a variable is `"true"`
- `variables` — map of variable names to `{ required: boolean }`
- `bg_image`, `illustration`, `brand_id`, `description` — optional metadata

## API

The backend exposes a REST API at `http://localhost:8000`. Interactive docs are available at:

- Swagger UI: [http://localhost:8000/docs](http://localhost:8000/docs)
- ReDoc: [http://localhost:8000/redoc](http://localhost:8000/redoc)

Key endpoints:

```
GET    /api/envs
GET    /api/{env}/templates
GET    /api/{env}/templates/{keyword}
POST   /api/{env}/templates
PUT    /api/{env}/templates/{keyword}/{version}
DELETE /api/{env}/templates/{keyword}/{version}
POST   /api/{env}/templates/{keyword}/{version}/restore
POST   /api/migrate/preview
POST   /api/migrate/apply
```
