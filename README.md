# Company document Q&A API

HR administrators upload company policy PDFs. Approved employees ask questions such as “How many days of annual leave can I carry forward?” The API searches completed company documents and returns an answer with the retrieved document names and chunk indexes.

## Run locally

Use Node.js 24, PostgreSQL with pgvector installed, Redis at 127.0.0.1:6379, and a Gemini API key. In the target PostgreSQL database run:

```sql
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA public;
```

Create a local .env with DATABASE_URL, GEMINI_API_KEY and JWT_SECRET (a random secret of at least 32 characters). Keep EMBEDDING_DIM at 768 to match the database schema. PORT defaults to 3000. Gemini processes document text for embeddings and receives retrieved excerpts when answering questions.

```sh
npm ci
npm run db:migrate
npm start
```

Start **npm run worker** in a second terminal from the same directory so both processes share the uploads folder. Run **npm test** for automated checks.

## Account setup

Register with an email and password. New and migrated accounts start pending. A trusted database operator verifies the account holder through the company directory before granting access. Registration alone does not establish employment or email ownership. Substitute each verified account ID below.

```sql
UPDATE users SET role = 'admin' WHERE id = '<verified HR user UUID>';
UPDATE users SET role = 'employee' WHERE id = '<verified employee UUID>';
```

Set a role back to pending to revoke company access. Changes apply on the next protected request. Existing personal PDFs stay private after migration. HR can re-upload reviewed policies to publish them. Each deployment represents one company.

## Try the workflow

| Method and path | Caller | Request or response |
| --- | --- | --- |
| POST /api/v1/auth/register | Anyone | JSON with email and password (8–72 characters, up to 72 UTF-8 bytes). Returns user ID. |
| POST /api/v1/auth/login | Registered account | JSON with email and password. Returns a one-hour token. |
| GET /api/v1/auth/me | Signed-in account | Returns the current account and role. |
| POST /api/v1/documents/upload | Admin | Multipart field named document, one PDF up to 10 MiB. Returns 202 and a document ID. |
| GET /api/v1/documents/:documentId/status | Uploading admin | Poll until completed or failed. |
| POST /api/v1/questions/ask | Employee or admin | JSON with a question of 1–1000 characters. Returns answer and sources. |
| GET /health and GET /health/db | Anyone | API and database availability. |

Send the login token as an Authorization header with the value **Bearer TOKEN**. Example in PowerShell, after setting the two token variables from separate login responses:

```powershell
$api = 'http://localhost:3000/api/v1'
curl.exe -H "Authorization: Bearer $hrToken" -F "document=@leave-policy.pdf" "$api/documents/upload"
# After the upload reaches completed, ask as an employee.
Invoke-RestMethod "$api/questions/ask" -Method Post -Headers @{Authorization="Bearer $employeeToken"} -ContentType 'application/json' -Body '{"question":"What does our leave policy say about carryover?"}'
```

A missing or invalid token returns 401. An authenticated account with insufficient access returns 403. If an upload stays queued, check Redis and the worker terminal. If there are no searchable policies, the answer includes an empty sources list.
