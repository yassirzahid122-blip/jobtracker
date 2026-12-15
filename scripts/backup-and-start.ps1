# Backs up the local MySQL database, then starts JobTracker.
# On its first start the app runs the Flyway migrations (V2 adds accounts,
# tracking fields and the status timeline to your existing table).
#
# Run from the project folder:   .\scripts\backup-and-start.ps1
# The password is asked once, kept only in this PowerShell process, never saved.

param(
    [string]$DbHost = "127.0.0.1",
    [int]$Port = 3307,
    [string]$User = "jobtracker_user",
    [string]$Database = "job_tracker_db"
)

$ErrorActionPreference = "Stop"
$projectDir = Split-Path -Parent $PSScriptRoot
Set-Location $projectDir

# ---------- find mysqldump ----------
$mysqldump = @(
    "C:\Program Files\MySQL\MySQL Server 9.1\bin\mysqldump.exe",
    "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $mysqldump) {
    $cmd = Get-Command mysqldump -ErrorAction SilentlyContinue
    if ($cmd) { $mysqldump = $cmd.Source }
}
if (-not $mysqldump) {
    Write-Host "Could not find mysqldump.exe. Is MySQL Server installed?" -ForegroundColor Red
    exit 1
}

# ---------- ask for the password ----------
$secure = Read-Host "MySQL password for $User" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)

# ---------- backup ----------
$backupDir = Join-Path $projectDir "backups"
New-Item -ItemType Directory -Force $backupDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupFile = Join-Path $backupDir "backup-before-v2-$stamp.sql"

# The password goes in a temporary option file (not on the command line,
# where other programs could see it) that is deleted right after the dump.
$optionFile = Join-Path $env:TEMP "jobtracker-mysql-$([guid]::NewGuid()).cnf"
Set-Content -Path $optionFile -Encoding ASCII -Value "[client]`npassword=`"$password`""

Write-Host "Backing up $Database to $backupFile ..." -ForegroundColor Cyan
try {
    & $mysqldump "--defaults-extra-file=$optionFile" -h $DbHost -P $Port -u $User `
        --no-tablespaces --single-transaction --routines `
        "--result-file=$backupFile" $Database
    $dumpExit = $LASTEXITCODE
}
finally {
    Remove-Item $optionFile -Force -ErrorAction SilentlyContinue
}

if ($dumpExit -ne 0) {
    Write-Host "Backup FAILED (mysqldump exit code $dumpExit). The app was NOT started." -ForegroundColor Red
    Write-Host "Check the password, and that MySQL is running on port $Port."
    exit 1
}

$content = Get-Content $backupFile -Raw
if (-not $content -or $content -notmatch "CREATE TABLE ``job_applications``") {
    Write-Host "The backup does not contain the job_applications table. The app was NOT started." -ForegroundColor Red
    exit 1
}

$rows = ([regex]::Matches($content, "INSERT INTO ``job_applications``")).Count
$sizeKb = [math]::Round((Get-Item $backupFile).Length / 1KB, 1)
Write-Host "Backup OK: $sizeKb KB, job_applications table included ($rows insert statement(s))." -ForegroundColor Green
Write-Host "To restore it later:  mysql -h $DbHost -P $Port -u $User -p $Database < `"$backupFile`"" -ForegroundColor DarkGray
Write-Host ""

# ---------- start the app ----------
$env:DB_PASSWORD = $password
$password = $null

Write-Host "Starting JobTracker on http://localhost:8080 (Ctrl+C to stop) ..." -ForegroundColor Cyan
& .\mvnw.cmd spring-boot:run
