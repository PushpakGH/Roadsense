param([string]$Url = 'http://127.0.0.1:5191')
$ErrorActionPreference = 'Stop'
if ($Url -notmatch '^https?://') { throw 'Provide an HTTP or HTTPS preview URL.' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$braveCandidates = @(
  (Join-Path $env:LOCALAPPDATA 'BraveSoftware/Brave-Browser/Application/brave.exe'),
  (Join-Path $env:ProgramFiles 'BraveSoftware/Brave-Browser/Application/brave.exe')
)
$braveExecutable = $braveCandidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
if (-not $braveExecutable) { throw 'Brave was not found. This helper does not substitute Chrome or install another browser.' }
$configDirectory = Join-Path $projectRoot 'apps/web/artifacts'
New-Item -ItemType Directory -Force -Path $configDirectory | Out-Null
$configPath = Join-Path $configDirectory 'brave-config.json'
$config = @{ browser = @{ browserName = 'chromium'; isolated = $true; launchOptions = @{ executablePath = $braveExecutable; headless = $false; args = @('--start-maximized') }; contextOptions = @{ viewport = $null } }; redactUrlParams = @('token','code') }
[System.IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 8), [System.Text.UTF8Encoding]::new($false))
Push-Location $projectRoot
try { & npx --yes --package '@playwright/cli' playwright-cli --session civicfix-brave open $Url --config $configPath --headed }
finally { Pop-Location }
