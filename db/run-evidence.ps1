# run-evidence.ps1
# One command that brings an existing Midas database up to date and produces every
# evidence file for the report. Safe to run again: applied migrations are skipped,
# tests roll back, demo transfers are reversed.
#
#   cd path\to\Midas\db
#   powershell -ExecutionPolicy Bypass -File .\run-evidence.ps1
#
# What it does:
#   1. Adds MIDAS_DATA_KEY and MIDAS_BACKUP_KEY to .env if they're missing (random values)
#   2. Restarts the container so it picks up .env and postgresql.conf changes
#   3. Applies new migrations (005 onwards) that this database doesn't have yet
#   4. Encrypts synthetic mobile numbers for every customer
#   5. Runs every test and demo, saving each output to ..\docs\evidence\*.txt

# Native commands report failure through $LASTEXITCODE, which is checked after each one.
# ('Stop' would make Windows PowerShell 5 abort whenever docker writes progress to stderr.)
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
Set-Location $PSScriptRoot
$evidence = Join-Path $PSScriptRoot '..\docs\evidence'
New-Item -ItemType Directory -Force $evidence | Out-Null

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host "STOPPED: $text" -ForegroundColor Red; exit 1 }

# Runs a command inside the container as the postgres OS user; stderr merged in.
function InDb([string]$command) {
  $out = docker exec -u postgres midas-db bash -c "$command 2>&1"
  return @{ Output = $out; Code = $LASTEXITCODE }
}

function Save-Evidence([string]$name, [string]$command, [string]$summaryPattern) {
  Write-Host ("   {0,-24}" -f $name) -NoNewline
  $r = InDb $command
  $header = @("# $name", "# $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') on $env:COMPUTERNAME",
              "# docker exec -u postgres midas-db bash -c `"$command`"", "")
  $path = Join-Path $evidence "$name.txt"
  [IO.File]::WriteAllLines($path, [string[]]($header + $r.Output), [Text.UTF8Encoding]::new($false))
  $fails = @($r.Output | Select-String -Pattern '\bFAIL\b|^ERROR|RESULT: FAIL|BROKEN' -CaseSensitive).Count
  $summary = if ($summaryPattern) { ($r.Output | Select-String -Pattern $summaryPattern | Select-Object -Last 1) } else { '' }
  if ($r.Code -ne 0 -or $fails -gt 0) {
    Write-Host "CHECK  ($fails problem lines, exit $($r.Code)) -> docs\evidence\$name.txt" -ForegroundColor Yellow
    $script:problems += $name
  } else {
    Write-Host "OK  $summary" -ForegroundColor Green
  }
}
$script:problems = @()

# --- 0. Docker -----------------------------------------------------------------------
Step 'Checking Docker'
docker info *> $null
if ($LASTEXITCODE -ne 0) { Fail 'Docker Desktop is not running. Open it, wait for "Engine running", run this again.' }
if (-not (Test-Path .env)) { Fail 'db\.env not found. Follow db\README.md first-time setup.' }

# --- 1. Keys in .env -------------------------------------------------------------------
Step 'Checking keys in .env'
function New-Hex([int]$bytes) {
  $b = New-Object byte[] $bytes
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  ($b | ForEach-Object { $_.ToString('x2') }) -join ''
}
$envPath = Join-Path $PSScriptRoot '.env'
$lines = [Collections.Generic.List[string]]([IO.File]::ReadAllLines($envPath))
$added = @()
foreach ($key in 'MIDAS_DATA_KEY', 'MIDAS_BACKUP_KEY') {
  $i = $lines.FindIndex({ param($l) $l -match "^$key=" })
  if ($i -lt 0 -or $lines[$i] -match "^$key=(change-me.*)?$") {
    $value = New-Hex 32
    if ($i -lt 0) { $lines.Add("$key=$value") } else { $lines[$i] = "$key=$value" }
    $added += $key
  }
}
if ($added.Count -gt 0) {
  # No byte-order mark: Docker would read it as part of the first variable's name.
  [IO.File]::WriteAllLines($envPath, $lines, [Text.UTF8Encoding]::new($false))
  Write-Host "   Generated: $($added -join ', ')" -ForegroundColor Yellow
  Write-Host "   IMPORTANT: copy these two lines from db\.env into a password manager." -ForegroundColor Yellow
  Write-Host "   Without MIDAS_BACKUP_KEY the backups can't be restored; without MIDAS_DATA_KEY" -ForegroundColor Yellow
  Write-Host "   the encrypted mobile numbers can't be read." -ForegroundColor Yellow
} else {
  Write-Host '   MIDAS_DATA_KEY and MIDAS_BACKUP_KEY already set'
}

# --- 2. Restart with the new settings -----------------------------------------------
Step 'Restarting the database container with the current .env and postgresql.conf'
docker compose up -d --force-recreate | Out-Host
$deadline = (Get-Date).AddSeconds(90)
do {
  Start-Sleep -Seconds 2
  $health = docker inspect -f '{{.State.Health.Status}}' midas-db 2>$null
} until ($health -eq 'healthy' -or (Get-Date) -gt $deadline)
if ($health -ne 'healthy') { Fail 'midas-db did not become healthy. Run: docker compose logs db' }
Write-Host '   midas-db is healthy'

# --- 3. Migrations -------------------------------------------------------------------
Step 'Applying new migrations'
$status = InDb 'psql -X -d midas -f /scripts/migration-status.sql'
if ($status.Code -ne 0 -or "$($status.Output)" -notmatch '^001_extensions') {
  $status.Output | Out-Host; Fail 'could not read which migrations are applied'
}
$applied = $status.Output
$applied = "$applied".Trim().Split(',')
foreach ($file in Get-ChildItem migrations -Filter '*.sql' | Sort-Object Name) {
  $name = $file.BaseName
  if ($applied -contains $name) { Write-Host "   $name (already applied)"; continue }
  Write-Host "   $name ... " -NoNewline
  $r = InDb "psql -X -q -v ON_ERROR_STOP=1 -d midas -f /docker-entrypoint-initdb.d/$($file.Name)"
  if ($r.Code -ne 0) { $r.Output | Out-Host; Fail "migration $name failed (nothing after it was applied)" }
  InDb "psql -X -q -d midas -v name=$name -f /scripts/record-migration.sql" | Out-Null
  Write-Host 'applied' -ForegroundColor Green
}

# --- 4. Encrypted mobile numbers -----------------------------------------------------
Step 'Encrypting synthetic mobile numbers'
$r = InDb 'psql -X -d midas -f /seed/seed-mobile.sql'
$r.Output | Select-Object -Last 3 | Out-Host

# --- 5. Evidence ---------------------------------------------------------------------
Step 'Running tests and demos (saved to docs\evidence)'
Save-Evidence 'tests-constraints'   'psql -X -d midas -f /tests/constraints.sql'      ''
Save-Evidence 'tests-access'        'psql -X -d midas -f /tests/access.sql'           ''
Save-Evidence 'hardening-scan'      'psql -X -d midas -f /tests/hardening.sql'        '^\s+\d+\s+\|'
Save-Evidence 'tests-sqli'          'psql -X -d midas -f /tests/sqli.sql'             ''
Save-Evidence 'tests-encryption'    'psql -X -d midas -f /tests/encryption.sql'       ''
Save-Evidence 'audit-tamper-demo'   'psql -X -d midas -f /tests/audit_tamper.sql'     ''
Save-Evidence 'audit-anchor'        'bash /scripts/anchor-audit.sh && bash /scripts/anchor-audit.sh verify' 'Anchor saved'
Save-Evidence 'perf'                'psql -X -d midas -f /tests/perf.sql'             'Q2 my wallet'
Save-Evidence 'concurrency'         'bash /tests/concurrency.sh'                      'of 40 transfers'
Save-Evidence 'backup'              'bash /scripts/backup.sh'                         'Backup finished'
Save-Evidence 'restore-drill'       'bash /scripts/restore-drill.sh'                  'TOTAL restore time'
Save-Evidence 'restore-drill-pitr'  'bash /scripts/restore-drill.sh --pitr'           'PITR:'
Save-Evidence 'healthcheck'         'psql -X -d midas -f /scripts/healthcheck.sql'    ''

# --- 6. App settings ----------------------------------------------------------------
Step 'App settings (.env.local)'
$appEnv = Join-Path $PSScriptRoot '..\.env.local'
if (Test-Path $appEnv) {
  Write-Host '   .env.local already exists (left unchanged)'
} else {
  $vals = @{}
  foreach ($l in [IO.File]::ReadAllLines($envPath)) { if ($l -match '^([A-Z_]+)=(.*)$') { $vals[$Matches[1]] = $Matches[2] } }
  $port = if ($vals['DB_PORT']) { $vals['DB_PORT'] } else { '5432' }
  $ca = (Resolve-Path (Join-Path $PSScriptRoot 'certs\ca.crt')).Path
  $app = @(
    '# Made by db/run-evidence.ps1 from db/.env. Gitignored.',
    'PG_HOST=127.0.0.1', "PG_PORT=$port", 'PG_DATABASE=midas', "PG_CA_FILE=$ca",
    "PG_CUSTOMER_PASSWORD=$($vals['MIDAS_CUSTOMER_APP_PASSWORD'])",
    "PG_CASHIER_PASSWORD=$($vals['MIDAS_CASHIER_APP_PASSWORD'])",
    "PG_ADMIN_PASSWORD=$($vals['MIDAS_ADMIN_APP_PASSWORD'])",
    "SESSION_SECRET=$(New-Hex 32)"
  )
  [IO.File]::WriteAllLines($appEnv, [string[]]$app, [Text.UTF8Encoding]::new($false))
  Write-Host '   Created .env.local for the app. Start it with: cd ..; npm install; npm run dev'
}

Step 'Done'
if ($script:problems.Count -gt 0) {
  Write-Host "Look at: $($script:problems -join ', ') (files in docs\evidence)" -ForegroundColor Yellow
} else {
  Write-Host 'Everything passed. Evidence is in docs\evidence.' -ForegroundColor Green
}
Write-Host "`nCommit the evidence:"
Write-Host '   cd ..; git add docs/evidence; git commit -m "Add evidence from the full test and backup run"; git push'
