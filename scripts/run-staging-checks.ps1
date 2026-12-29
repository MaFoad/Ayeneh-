$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$env:AYENEH_BASE_URL = 'https://ayeneh-staging.minab16000.workers.dev'

Write-Host 'مرحله ۱ از ۲: آزمون HTTP عمومی staging (بدون ورود و بدون تغییر داده)'
& node '.\scripts\test-public-http.mjs'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

function Read-LocalSecret([string]$Prompt) {
  $secure = Read-Host $Prompt -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

try {
  Write-Host 'مرحله ۲ از ۲: آزمون نقش‌ها با حساب‌های آزمایشی staging'
  foreach ($role in @('CUSTOMER','OWNER','ADMIN')) {
    $phoneName = 'AYENEH_' + $role + '_PHONE'
    $passwordName = 'AYENEH_' + $role + '_PASSWORD'
    $phone = Read-Host "شماره حساب آزمایشی $role در staging"
    $password = Read-LocalSecret "رمز حساب آزمایشی $role (ورودی مخفی)"
    [Environment]::SetEnvironmentVariable($phoneName,$phone,'Process')
    [Environment]::SetEnvironmentVariable($passwordName,$password,'Process')
    $password = $null
  }
  & node '.\scripts\test-api-role-regression.mjs'
  exit $LASTEXITCODE
}
finally {
  foreach ($role in @('CUSTOMER','OWNER','ADMIN')) {
    [Environment]::SetEnvironmentVariable(('AYENEH_' + $role + '_PHONE'),$null,'Process')
    [Environment]::SetEnvironmentVariable(('AYENEH_' + $role + '_PASSWORD'),$null,'Process')
  }
  Remove-Item Env:AYENEH_BASE_URL -ErrorAction SilentlyContinue
}
