# Writes app/web/.env.local from the Azure Terraform outputs (the file is gitignored).
# Usage (from the repo root):  ./app/web/scripts/write-env.ps1 [-GaMeasurementId G-XXXXXXX]
param([string]$GaMeasurementId = '')
$ErrorActionPreference = 'Continue'

$webDir = Resolve-Path (Join-Path $PSScriptRoot '..')
$tf = Join-Path $webDir '..\..\infra\azure'
$functionUrl = terraform "-chdir=$tf" output -raw function_url
$clientId = terraform "-chdir=$tf" output -raw entra_client_id
if (-not $functionUrl -or -not $clientId) { throw 'Could not read Terraform outputs' }

$lines = @(
  "VITE_API_URL=$($functionUrl.TrimEnd('/'))/api",
  "VITE_ENTRA_CLIENT_ID=$clientId",
  "VITE_GA_MEASUREMENT_ID=$GaMeasurementId"
)
# UTF-8 without BOM, so Vite reads the first key correctly.
[IO.File]::WriteAllLines((Join-Path $webDir '.env.local'), $lines)
Write-Output "Wrote $webDir\.env.local"
