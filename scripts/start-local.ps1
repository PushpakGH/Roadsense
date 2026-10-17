$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

if (-not (Test-Path (Join-Path $projectRoot 'apps/api/.env'))) {
    throw 'apps/api/.env is missing. Copy apps/api/.env.example to apps/api/.env and keep AUTH_ENABLED=true, ALLOW_LOCAL_AUTH_SETUP=true, and STORAGE_PROVIDER=local.'
}

$mongoData = Join-Path $projectRoot 'storage/mongodb'
$runtimeDir = Join-Path $projectRoot 'storage/runtime'
New-Item -ItemType Directory -Force -Path $mongoData, $runtimeDir | Out-Null

$mongoPortOpen = $false
$client = [System.Net.Sockets.TcpClient]::new()
try {
    $connect = $client.BeginConnect('127.0.0.1', 27017, $null, $null)
    $mongoPortOpen = $connect.AsyncWaitHandle.WaitOne(250) -and $client.Connected
} catch {
    $mongoPortOpen = $false
} finally {
    $client.Dispose()
}

if (-not $mongoPortOpen -and (Test-Path (Join-Path $mongoData 'mongod.lock'))) {
    Write-Host 'MongoDB already owns the local data directory; reusing that instance.'
} elseif (-not $mongoPortOpen) {
    $mongodCommand = Get-Command mongod -ErrorAction SilentlyContinue
    if (-not $mongodCommand) {
        throw 'MongoDB Server was not found. Install MongoDB Community Server, then run npm run dev:local again.'
    }

    $mongoProcess = Start-Process -FilePath $mongodCommand.Source `
        -ArgumentList @('--dbpath', $mongoData, '--bind_ip', '127.0.0.1', '--port', '27017') `
        -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $runtimeDir 'mongodb.log') `
        -RedirectStandardError (Join-Path $runtimeDir 'mongodb-error.log')

    $deadline = (Get-Date).AddSeconds(20)
    do {
        Start-Sleep -Milliseconds 400
        if ($mongoProcess.HasExited) {
            throw "MongoDB exited during startup. Check storage/runtime/mongodb-error.log."
        }
        $client = [System.Net.Sockets.TcpClient]::new()
        try {
            $connect = $client.BeginConnect('127.0.0.1', 27017, $null, $null)
            $mongoPortOpen = $connect.AsyncWaitHandle.WaitOne(250) -and $client.Connected
        } catch {
            $mongoPortOpen = $false
        } finally {
            $client.Dispose()
        }
    } while (-not $mongoPortOpen -and (Get-Date) -lt $deadline)

    if (-not $mongoPortOpen) {
        throw 'MongoDB did not become ready within 20 seconds. Check storage/runtime/mongodb-error.log.'
    }
    Write-Host "Started local MongoDB (PID $($mongoProcess.Id)); database files stay under storage/mongodb."
} else {
    Write-Host 'Using MongoDB already listening on 127.0.0.1:27017.'
}

Write-Host 'Starting RoadSense web app and API. Open http://127.0.0.1:5173/.'
npm run dev
