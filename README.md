# Planora

A simple personal planner (tasks, calendar, notes) built as a multi-cloud application on **Azure** and **AWS**.

CSE 415 Fundamentals of Cloud Computing, Term Project.

## Architecture

_Diagram and component table: coming soon._

| Component | Cloud | Service |
|---|---|---|
| Front end | Azure | Static Web Apps |
| Backend API | Azure | Functions (HTTP) |
| Secrets | Azure | Key Vault |
| Identity | Azure | Microsoft Entra ID |
| File storage (private) | AWS | S3 |
| Event-triggered function | AWS | Lambda (S3 ObjectCreated) |
| Database | AWS | DynamoDB |

### File upload flow

```
Browser ──1. ask for upload URL──▶ Azure Functions API
Browser ◀──2. presigned S3 URL───── (signed with the planora-api IAM user)
Browser ──3. PUT file────────────▶ S3 (private bucket, users/{userId}/{taskId}/{fileId}/{fileName})
S3 ──4. ObjectCreated event──────▶ Lambda planora-file-processor
Lambda ──5. file record──────────▶ DynamoDB (pk USER#{userId}, sk FILE#{taskId}#{fileId})
```

### AWS resources ([`infra/aws`](infra/aws))

- **S3** `planora-files-<account>`: private (public access blocked), AES256 encryption, CORS for the web origin only.
- **DynamoDB** `planora`: one table, on-demand billing. `pk = USER#{userId}`, `sk = TASK#… | NOTE#… | FILE#…`.
- **Lambda** `planora-file-processor` ([`app/lambda/handler.py`](app/lambda/handler.py)): triggered by S3 uploads under `users/`, writes the file's metadata to DynamoDB.
- **IAM**, least privilege:
  - Lambda role: write its own logs, read `users/*` objects, `PutItem` on the table.
  - `planora-api` IAM user for the Azure API: item read/write and `Query` on the table, object put/get/delete under `users/*`. The API runs outside AWS, so it cannot use an IAM role.

### Azure resources ([`infra/azure`](infra/azure))

Resource group `planora-rg` in **swedencentral**, except the Static Web App. A 5-character random suffix keeps globally unique names (Key Vault, storage, Function App) free of collisions.

- **Static Web App** `planora-web`, Free tier, **eastus2**. SWA is not offered in swedencentral, and westeurope refused new Free Trial customers when we deployed. Static content is served from a global edge network, so the region has little effect on page load speed.
- **Function App** `planora-api-<suffix>` on the **Flex Consumption** plan (pay per use, scales to zero, at most 40 instances), Node.js 24, HTTPS only. CORS allows the SWA origin and the local dev server only. It has a system-assigned **managed identity**, an Azure-managed identity with no password, used for:
  - its storage account `planorafunc<suffix>` (deployment package and host state). Shared access keys are disabled on this account, so the identity is the only way in. Role: Storage Blob Data Owner.
  - Key Vault. Role: Key Vault Secrets User (read only).
- **Key Vault** `planora-kv-<suffix>`, access by Azure RBAC roles, soft delete 7 days.
- **Application Insights** with a **Log Analytics** workspace (30-day retention): API logs and request telemetry.
- **Entra ID app registration** "Planora": work, school and personal Microsoft accounts can sign in. The front end is a single-page app that uses PKCE and has no client secret. The app exposes the API scope `api://<client id>/access_as_user`, and the API accepts only tokens issued for it.

### Secrets

The `planora-api` access key is created by Terraform. The Azure stack reads it from the AWS stack's remote state and stores it in Azure Key Vault. The Function App's settings hold only **Key Vault references** (`@Microsoft.KeyVault(SecretUri=…)`), and the platform resolves them at runtime with the app's managed identity. The key never appears in code, app settings or this repository. It does exist in the Terraform state files, which are kept in private, encrypted stores (S3 for AWS, Azure Storage with Entra-only access for Azure).

```
AWS stack ──outputs (remote state)──▶ Azure stack ──writes──▶ Key Vault
Function App ──managed identity, read only──▶ Key Vault ──▶ AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY
```

### Known provider issues (azurerm 4.81)

- On a **fresh** deployment, the first `terraform apply` fails at the Function App with "Provider produced inconsistent final plan" (CORS origins are not known until the Static Web App exists). Run `terraform apply` again; it completes.
- On a fresh deployment, restart the Function App once after apply (`az functionapp restart`). Its first Key Vault lookup happens before its read role exists, and Azure caches that failure.
- The provider writes a storage connection string with an empty key on every Function App update. [`functions.tf`](infra/azure/functions.tf) overrides it with an empty value so the host uses its managed identity. Because of this, every `terraform plan` shows one in-place change to `app_settings`; it is expected and harmless.

### Sign-in and authorization

```
Browser ──1. sign in (PKCE)──────────▶ Microsoft Entra ID ──▶ access token for api://<client id>/access_as_user
Browser ──2. request + Bearer token──▶ Azure Functions API
API ──3. checks the token, then reads AWS keys from Key Vault (managed identity)
API ──4. reads and writes only USER#{token sub}──▶ DynamoDB / S3
```

The API checks each token in code ([`auth.js`](app/api/src/lib/auth.js)):

- signature against Microsoft's published keys (RS256);
- issuer matches the token's tenant, audience is this app, version 2.0;
- `azp` is this app, so a token issued to another app is refused;
- scope includes `access_as_user`, so an ID token is refused.

A user's id is the token's `sub` claim. Every query uses `pk = USER#{sub}`, so a user can reach only their own tasks, notes and files.

### API ([`app/api`](app/api))

Node.js 24, Azure Functions v4 programming model. All routes are under `/api` and, except `health`, need a valid token.

| Method | Route | Does |
|---|---|---|
| GET | `/health` | Liveness check, no token |
| GET | `/me` | The signed-in user's id and name |
| GET, POST | `/tasks` | List tasks with their files; create a task (title, due date, priority) |
| PATCH, DELETE | `/tasks/{id}` | Edit or complete a task; delete it and its files |
| GET, POST | `/tasks/{id}/files` | List files; get a presigned upload URL |
| GET, DELETE | `/tasks/{id}/files/{fileId}` | Get a presigned download URL; delete the file |
| GET, POST | `/notes` | List notes; create a note |
| PATCH, DELETE | `/notes/{id}` | Edit or delete a note |

Files do not pass through the API. Upload and download URLs are valid for 5 minutes. An upload URL is locked to one file's size and content type. The limit is 10 MB per file and 20 files per task. Only PNG, JPEG, GIF and WebP open in the browser; other types always download.

### Front end ([`app/web`](app/web))

Vite and plain JavaScript, no UI framework. Sign-in with MSAL ([`@azure/msal-browser`](https://www.npmjs.com/package/@azure/msal-browser)), month view with FullCalendar (loaded only when the Calendar tab opens). Three views: Tasks, Calendar, Notes.

### Analytics

Google Analytics 4. The site sends a custom `task_completed` event when a task is marked done, with `priority`, `had_due_date` and `overdue` parameters. The measurement ID is not a secret; it is set at build time (`VITE_GA_MEASUREMENT_ID`). Leave it empty to turn analytics off.

## Repository layout

```
app/web          Front end (static site)
app/api          Azure Functions HTTP API
app/lambda       AWS Lambda (S3 event handler)
infra/bootstrap  One-time script that creates the Terraform state stores
infra/azure      Terraform for Azure resources
infra/aws        Terraform for AWS resources
.github/workflows CI/CD (GitHub Actions + OIDC)
```

## Setup

Needs: Terraform, Azure CLI, AWS CLI, Node.js 24, PowerShell. Run from the repository root.

1. Create the budgets and the Terraform state stores (see Manual steps below).
2. Deploy AWS, then Azure:
   ```powershell
   terraform -chdir=infra/aws init; terraform -chdir=infra/aws apply
   terraform -chdir=infra/azure init; terraform -chdir=infra/azure apply
   ```
3. Deploy the API code to the Function App:
   ```powershell
   ./app/api/scripts/deploy.ps1
   ```
4. Run the site locally. `write-env.ps1` fills `app/web/.env.local` (gitignored) from the Terraform outputs.
   ```powershell
   ./app/web/scripts/write-env.ps1 -GaMeasurementId G-XXXXXXXXXX
   npm --prefix app/web ci
   npm --prefix app/web run dev
   ```
   Open http://localhost:5173 and sign in with a Microsoft account.

Deployment of the site to Static Web Apps by GitHub Actions: _coming soon._

## Manual steps (not in Terraform) and why

1. **Budget alerts** on both accounts (5 USD/month). Created before any Terraform run, so cost protection exists from the start.
2. **Terraform state stores** (Azure Storage container, AWS S3 bucket), created by [`infra/bootstrap/bootstrap.ps1`](infra/bootstrap/bootstrap.ps1). Terraform cannot create the backend it stores its own state in.

## Cost

_Estimate and actual cost screenshot: coming soon._

## Contribution

Solo project.
