# Packages the API and uploads it to the Flex Consumption Function App (zip deploy).
# Needs: Node 24, Azure CLI signed in (az login), Terraform with access to the Azure state.
# Usage (from the repo root):  ./app/api/scripts/deploy.ps1
param(
  [string]$ResourceGroup,
  [string]$AppName
)
# 'Continue': in Windows PowerShell 5.1, 'Stop' treats any stderr line from a native tool
# (az prints warnings there) as a failure. Exit codes are checked after each tool instead.
$ErrorActionPreference = 'Continue'

$apiDir = Resolve-Path (Join-Path $PSScriptRoot '..')
$repoRoot = Resolve-Path (Join-Path $apiDir '..\..')

# Names come from the Azure Terraform outputs unless given.
if (-not $ResourceGroup) { $ResourceGroup = terraform "-chdir=$repoRoot\infra\azure" output -raw resource_group_name }
if (-not $AppName) { $AppName = terraform "-chdir=$repoRoot\infra\azure" output -raw function_app_name }
if (-not $ResourceGroup -or -not $AppName) { throw 'Could not read names from Terraform outputs' }

Push-Location $apiDir
try {
  # Production dependencies only, exactly as in package-lock.json.
  npm ci --omit=dev --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'npm ci failed' }

  $dist = Join-Path $apiDir 'dist'
  New-Item -ItemType Directory -Force $dist | Out-Null
  $zip = Join-Path $dist 'api.zip'
  if (Test-Path $zip) { Remove-Item $zip }

  # Windows tar writes forward-slash paths, which the Linux host needs (Compress-Archive in PS 5.1 does not).
  & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip host.json package.json src node_modules
  if ($LASTEXITCODE -ne 0) { throw 'zip failed' }

  az functionapp deployment source config-zip --resource-group $ResourceGroup --name $AppName --src $zip
  if ($LASTEXITCODE -ne 0) { throw 'deploy failed' }
}
finally {
  Pop-Location
}
