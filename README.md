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
