<#
.SYNOPSIS
  One-time setup of the Terraform remote state stores for Planora.

.DESCRIPTION
  Terraform cannot create the backend that stores its own state, so this
  script creates both state stores once, before any `terraform init`.
  It is safe to run again: existing resources are kept.

  Azure: resource group, storage account (no shared keys, no public blobs,
         blob versioning on) and a private "tfstate" container. The signed-in
         user gets "Storage Blob Data Contributor" so Terraform can use
         Entra ID auth instead of access keys.
  AWS:   S3 bucket with versioning, default encryption and all public access
         blocked. Terraform locks state with a lock file in the same bucket
         (use_lockfile = true), so no DynamoDB lock table is needed.

  Prerequisites: `az login` and `aws login --profile planora`.
#>
param(
  [string]$AzureLocation = 'swedencentral',
  [string]$AzureResourceGroup = 'planora-tfstate-rg',
  [string]$AzureContainer = 'tfstate',
  [string]$AwsRegion = 'eu-north-1',
  [string]$AwsProfile = 'planora'
)

$ErrorActionPreference = 'Stop'

function Invoke-Cli {
  # Runs a native command and stops the script if it fails.
  param([scriptblock]$Command)
  $out = & $Command
  if ($LASTEXITCODE -ne 0) { throw "Command failed: $Command" }
  return $out
}

# ---------------- Azure ----------------
Write-Host '== Azure state store =='
$subId = Invoke-Cli { az account show --query id -o tsv }
Write-Host "Subscription: $subId"

# A new subscription must register each resource provider before first use.
$providers = 'Microsoft.Storage', 'Microsoft.Web', 'Microsoft.KeyVault', 'Microsoft.Insights', 'Microsoft.OperationalInsights'
foreach ($p in $providers) {
  $state = Invoke-Cli { az provider show -n $p --query registrationState -o tsv }
  if ($state -ne 'Registered') {
    Write-Host "Registering $p (current: $state)"
    Invoke-Cli { az provider register -n $p --wait -o none }
  }
}

Invoke-Cli { az group create -n $AzureResourceGroup -l $AzureLocation --tags project=planora purpose=tfstate -o none }

$saName = Invoke-Cli { az storage account list -g $AzureResourceGroup --query "[0].name" -o tsv }
if (-not $saName) {
  $suffix = -join ((48..57) + (97..122) | Get-Random -Count 6 | ForEach-Object { [char]$_ })
  $saName = "planoratfstate$suffix"
  Write-Host "Creating storage account $saName"
  Invoke-Cli { az storage account create -n $saName -g $AzureResourceGroup -l $AzureLocation `
      --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 `
      --allow-blob-public-access false --allow-shared-key-access false `
      --tags project=planora purpose=tfstate -o none }
} else {
  Write-Host "Storage account exists: $saName"
}

Invoke-Cli { az storage account blob-service-properties update -n $saName -g $AzureResourceGroup --enable-versioning true -o none }

$saId = Invoke-Cli { az storage account show -n $saName -g $AzureResourceGroup --query id -o tsv }
$userId = Invoke-Cli { az ad signed-in-user show --query id -o tsv }
# (No parentheses in --query: az.cmd on Windows breaks on them.)
$hasRole = Invoke-Cli { az role assignment list --assignee $userId --scope $saId --role 'Storage Blob Data Contributor' --query '[].id' -o tsv }
if (-not $hasRole) {
  Write-Host 'Granting Storage Blob Data Contributor to signed-in user'
  Invoke-Cli { az role assignment create --assignee-object-id $userId --assignee-principal-type User `
      --role 'Storage Blob Data Contributor' --scope $saId -o none }
}

# Role assignments can take a few minutes to apply, so retry.
$created = $false
$ErrorActionPreference = 'Continue'   # failures are expected until the role applies
for ($i = 1; $i -le 12 -and -not $created; $i++) {
  az storage container create -n $AzureContainer --account-name $saName --auth-mode login -o none 2>$null
  if ($LASTEXITCODE -eq 0) { $created = $true } else {
    Write-Host "Waiting for role assignment to apply (try $i/12)..."
    Start-Sleep -Seconds 15
  }
}
$ErrorActionPreference = 'Stop'
if (-not $created) { throw "Could not create container '$AzureContainer'. Try again in a few minutes." }
Write-Host "Azure container ready: $saName/$AzureContainer"

# ---------------- AWS ----------------
Write-Host '== AWS state store =='
$accountId = Invoke-Cli { aws sts get-caller-identity --profile $AwsProfile --query Account --output text }
$bucket = "planora-tfstate-$accountId"

$ErrorActionPreference = 'Continue'   # head-bucket fails by design when the bucket is missing
aws s3api head-bucket --bucket $bucket --profile $AwsProfile 2>$null
$bucketMissing = ($LASTEXITCODE -ne 0)
$ErrorActionPreference = 'Stop'
if ($bucketMissing) {
  Write-Host "Creating bucket $bucket"
  Invoke-Cli { aws s3api create-bucket --bucket $bucket --region $AwsRegion --profile $AwsProfile `
      --create-bucket-configuration "LocationConstraint=$AwsRegion" --output text }
} else {
  Write-Host "Bucket exists: $bucket"
}

Invoke-Cli { aws s3api put-public-access-block --bucket $bucket --profile $AwsProfile `
    --public-access-block-configuration 'BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true' }
Invoke-Cli { aws s3api put-bucket-versioning --bucket $bucket --profile $AwsProfile --versioning-configuration Status=Enabled }
Invoke-Cli { aws s3api put-bucket-encryption --bucket $bucket --profile $AwsProfile `
    --server-side-encryption-configuration '{\"Rules\":[{\"ApplyServerSideEncryptionByDefault\":{\"SSEAlgorithm\":\"AES256\"}}]}' }
Invoke-Cli { aws s3api put-bucket-tagging --bucket $bucket --profile $AwsProfile `
    --tagging 'TagSet=[{Key=project,Value=planora},{Key=purpose,Value=tfstate}]' }
Write-Host "AWS bucket ready: $bucket"

Write-Host ''
Write-Host 'Done. Use these in the Terraform backend blocks:'
Write-Host "  Azure: resource_group_name=$AzureResourceGroup storage_account_name=$saName container_name=$AzureContainer"
Write-Host "  AWS:   bucket=$bucket region=$AwsRegion"
