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

### Secrets

The `planora-api` access key is created by Terraform. The Azure stack reads it from the AWS stack's remote state and stores it in Azure Key Vault; the API reads it from Key Vault at runtime. The key never appears in code or in this repository. It does exist in the Terraform state file, which is kept in a private, encrypted, versioned S3 bucket.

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

_Coming soon._

## Manual steps (not in Terraform) and why

1. **Budget alerts** on both accounts (5 USD/month). Created before any Terraform run, so cost protection exists from the start.
2. **Terraform state stores** (Azure Storage container, AWS S3 bucket), created by [`infra/bootstrap/bootstrap.ps1`](infra/bootstrap/bootstrap.ps1). Terraform cannot create the backend it stores its own state in.

## Cost

_Estimate and actual cost screenshot: coming soon._

## Contribution

Solo project.
