$ErrorActionPreference = 'Stop'
$taskRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$taskScratch = Join-Path ([System.IO.Path]::GetTempPath()) ('bilimyol-computer-db-' + [guid]::NewGuid().ToString('N'))
$taskPgBin = Split-Path (Get-Command initdb.exe -ErrorAction Stop).Source
$taskPortProbe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, 0)
$taskPortProbe.Start()
$taskPort = $taskPortProbe.LocalEndpoint.Port
$taskPortProbe.Stop()
New-Item -ItemType Directory -Path $taskScratch | Out-Null
$taskData = Join-Path $taskScratch 'data'
$taskLog = Join-Path $taskScratch 'postgres.log'
$taskPsql = Join-Path $taskPgBin 'psql.exe'
$taskPgCtl = Join-Path $taskPgBin 'pg_ctl.exe'
$taskStarted = $false
function Invoke-TestSql([string]$File) {
  & $taskPsql -X -h 127.0.0.1 -p $taskPort -U postgres -d postgres -v ON_ERROR_STOP=1 -q -f $File
  if ($LASTEXITCODE -ne 0) { throw "SQL failed: $File" }
}
try {
  & (Join-Path $taskPgBin 'initdb.exe') --auth=trust -U postgres --no-locale -E UTF8 -D $taskData *> (Join-Path $taskScratch 'initdb.log')
  if ($LASTEXITCODE -ne 0) { throw "initdb failed; see $taskScratch" }
  $taskServer = Start-Process -FilePath $taskPgCtl -ArgumentList @('-D', "`"$taskData`"", '-l', "`"$taskLog`"", '-o', "`"-h 127.0.0.1 -p $taskPort`"", '-w', 'start') -WindowStyle Hidden -PassThru
  if (-not $taskServer.WaitForExit(20000)) { throw "PostgreSQL startup timed out; see $taskLog" }
  if ($taskServer.ExitCode -ne 0) { throw "PostgreSQL failed to start; see $taskLog" }
  $taskStarted = $true

  # The fixture uses the owning schema's table declarations and isolated service stubs.
  $taskInitial = Get-Content -LiteralPath (Join-Path $taskRoot 'supabase/migrations/20260816000001_initial_schema.sql') -Raw
  $taskBootstrap = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'computer-literacy-bootstrap.sql') -Raw
  foreach ($taskTable in @('courses', 'skills', 'roadmap_nodes', 'lesson_progress', 'answer_attempts')) {
    $taskPattern = '(?s)CREATE TABLE IF NOT EXISTS public\.' + $taskTable + ' \(.*?\n\);'
    $taskMatch = [regex]::Match($taskInitial, $taskPattern)
    if (-not $taskMatch.Success) { throw "Owning table declaration not found: $taskTable" }
    $taskBootstrap += "`n" + $taskMatch.Value
  }
  $taskBootstrap += "`n" + (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'computer-literacy-services.sql') -Raw)
  $taskBootstrapPath = Join-Path $taskScratch 'bootstrap.sql'
  [System.IO.File]::WriteAllText($taskBootstrapPath, $taskBootstrap, [System.Text.UTF8Encoding]::new($false))
  Invoke-TestSql $taskBootstrapPath
  $taskMigration = Join-Path $taskRoot 'supabase/migrations/20261208000100_computer_literacy_course.sql'
  Invoke-TestSql $taskMigration
  Invoke-TestSql $taskMigration
  Invoke-TestSql (Join-Path $PSScriptRoot 'computer-literacy-assertions.sql')
  Write-Output 'PASS local PostgreSQL migration twice, 62 entries, answer sanitization, 80% completion, prerequisite gating, and user isolation'
} finally {
  if ($taskStarted) { & $taskPgCtl -D $taskData -m fast -w stop | Out-Null }
  Write-Output "Isolated test logs: $taskScratch"
}
