# Ai assistant

Ai assistant is a company policy Q&A workspace. HR admins publish PDFs. Approved employees ask questions and see the source documents and chunk indexes used to answer them. Each deployment represents one company.

The browser UI and JSON API share an Express server. A separate BullMQ worker extracts PDF text, chunks it and calls Gemini for embeddings. PostgreSQL with pgvector stores policy content and supports semantic search. Redis holds the processing queue. Gemini receives policy text for embeddings and receives retrieved excerpts with the question during answer generation.

## Local development

Use Node.js 24, PostgreSQL with pgvector, Redis and a Gemini API key. In the target PostgreSQL database, run as a role permitted to install extensions.

```sql
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
```

Copy `.env.example` to `.env` and fill in the database URL, Gemini key and a random JWT secret of at least 32 characters. Keep the embedding dimension at 768.

```sh
npm ci
npm run db:migrate
npm start
```

In a second shell from the same directory, run `npm run worker`. Open [Ai assistant](http://localhost:3000). The API and worker share the `uploads/` directory. The worker deletes temporary PDFs after successful processing or exhausted retries.

## Docker deployment

Docker Compose packages the API, worker, PostgreSQL, Redis and Caddy on a single host. Caddy is the public entry point. The other services communicate on the Compose network, and named volumes persist the database, queue, temporary uploads and TLS data. The migration service runs before the API and worker start.

1. Copy `deploy.env.example` to `.env.deploy`. Set a long, URL-safe database password, a random JWT secret of at least 32 characters and a Gemini key. Restrict access to this file.
2. For HTTPS, set `SITE_ADDRESS` to the deployment's DNS name, point it at the host and allow inbound TCP 80 and 443. For local staging, use `http://localhost`.
3. Build, start and inspect the services.

```sh
docker compose --env-file .env.deploy config --quiet
docker compose --env-file .env.deploy up --build -d
docker compose --env-file .env.deploy ps -a
docker compose --env-file .env.deploy logs migrate api worker
```

For an already initialized database, install pgvector before starting the migration service. The database initialization script runs when a fresh volume is created.

Place production access behind your company VPN or identity-aware proxy. For an internet-facing deployment, apply request rate limits at the edge for authentication, uploads and questions. Monitor service health, failed jobs, disk usage and Gemini quotas. Back up PostgreSQL regularly and test restore procedures before upgrades. Retain original policy PDFs in your company document store. Keep the API and worker on the same host with their shared upload volume.

## Accounts and policies

Register in the UI with a work email. New accounts start pending. A trusted operator verifies and provisions the first admin in PostgreSQL. After that, admins can open Access requests, verify each applicant through the company directory and click Approve to grant employee access. Applicants can click Check approval to enter the workspace.

```sql
UPDATE users SET role = 'admin' WHERE id = '<verified HR user UUID>';
UPDATE users SET role = 'employee' WHERE id = '<verified employee UUID>';
```

Set a role back to `pending` to revoke company access on the next protected request. Existing personal PDFs stay private. HR can re-upload reviewed documents to publish them.

## Verification

Run the automated suite with `npm test`. It includes frontend serving, role checks and a PDF-to-answer integration test that uses the real multipart upload, PDF parser and processing code with mocked external dependencies.

Run the live smoke test against a **staging instance** with working PostgreSQL, Redis, worker and Gemini credentials.

1. Register two staging accounts and assign them the `admin` and `employee` roles.
2. Set `SMOKE_BASE_URL` to the staging origin. Set `SMOKE_ADMIN_EMAIL`, `SMOKE_ADMIN_PASSWORD`, `SMOKE_EMPLOYEE_EMAIL` and `SMOKE_EMPLOYEE_PASSWORD` in the test shell.
3. Run `npm run test:smoke`.

The smoke test checks the homepage and database, signs in as both users, uploads [the fictional leave policy PDF](test/fixtures/demo-leave-policy.pdf), waits for processing and verifies that the answer states seven days and cites the uploaded document. The upload becomes a searchable policy, so use staging. To exercise the same flow in the browser, upload the PDF as the admin, wait for **Published**, then sign in as the employee and ask “How many days of unused annual leave can I carry forward?”

## API reference

Use `Authorization: Bearer <token>` with protected routes. Login tokens expire after one hour.

| Method and path | Access | Request or result |
| --- | --- | --- |
| POST /api/v1/auth/register | Public | Email and password. Returns the new user. |
| POST /api/v1/auth/login | Registered account | Email and password. Returns a token. |
| GET /api/v1/auth/me | Signed-in account | Returns the current user and role. |
| POST /api/v1/documents/upload | Admin | One PDF up to 10 MiB in the multipart field `document`. Returns HTTP 202 and a document ID. |
| GET /api/v1/documents/:documentId/status | Uploading admin | Returns the processing status. |
| POST /api/v1/questions/ask | Employee or admin | JSON with a `question` of 1–1000 characters. Returns an answer and sources. |
| GET /health and GET /health/db | Public | Check API and database availability. |

### Deploy from GitHub Actions

The **Deploy Ai assistant** workflow runs manually on main. It tests the selected revision and deploys the Compose stack over SSH to a Linux Docker host. The deployment user needs Docker Compose access. Set up DNS and HTTPS as described above.

On the server create `~/ai-assistant/.env.deploy` using the production settings from `deploy.env.example` and restrict its permissions to 600. The workflow uses the Compose project name `ai-assistant` across releases so its database and other named volumes persist. This targets a fresh deployment. When moving an existing stack, use its existing Compose project name and volumes.

In GitHub, open **Settings → Environments → production** and add the environment secrets `DEPLOY_HOST` (hostname), `DEPLOY_USER` (SSH user), `DEPLOY_SSH_KEY` (dedicated private key whose public key is authorized on the host), and `DEPLOY_KNOWN_HOSTS` (verified SSH host key entry for that hostname). The workflow connects on TCP 22. Keep application secrets in the server environment file.

Open **Actions → Deploy Ai assistant → Run workflow**, select **main**, and run it. After success, open the production site's `/health/db` endpoint and complete the account setup below.
