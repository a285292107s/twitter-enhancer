$ErrorActionPreference = 'Continue'

$root = Split-Path -Parent $PSScriptRoot
$logDir = Join-Path (Split-Path -Parent $root) 'browser-profiles\e2e-logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$stamp = Get-Date -Format 'yyyy-MM-dd-HHmm'
$log = Join-Path $logDir "e2e-$stamp.log"

Push-Location $root
try {
  "=== $stamp  verify ===" | Tee-Object -FilePath $log
  npm run verify 2>&1 | Tee-Object -FilePath $log -Append
  $verifyOk = $LASTEXITCODE -eq 0

  "=== $stamp  e2e:real ===" | Tee-Object -FilePath $log -Append
  npm run e2e:real 2>&1 | Tee-Object -FilePath $log -Append
  $e2eOk = $LASTEXITCODE -eq 0
} finally {
  Pop-Location
}

Get-ChildItem $logDir -Filter 'e2e-*.log' |
  Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 20 |
  Remove-Item -Force -ErrorAction SilentlyContinue

$marker = Join-Path $logDir 'LAST-FAILURE.txt'
if ($verifyOk -and $e2eOk) {
  Remove-Item $marker -Force -ErrorAction SilentlyContinue
  exit 0
}

@(
  "$stamp 失败：verify=$verifyOk e2e=$e2eOk"
  "日志：$log"
  if ($verifyOk -and -not $e2eOk) { '（verify 绿而 e2e 红 ⇒ 先排查 X 漂移与 x-te-e2e 登录态）' }
) | Set-Content -Path $marker
exit 1
