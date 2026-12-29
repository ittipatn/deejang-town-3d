param(
    [ValidateSet("start", "stop", "restart", "status")]
    [string]$Action = "start"
)

$ErrorActionPreference = "SilentlyContinue"
$Port = 5173
$Url = "http://localhost:$Port/"
$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PidFile = Join-Path $ProjectDir ".game-server.pid"

function Get-ServerProcessIds {
    $pids = @()
    $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($conns) {
        foreach ($c in $conns) {
            if ($c.OwningProcess -and ($pids -notcontains $c.OwningProcess)) {
                $pids += $c.OwningProcess
            }
        }
    }
    if (Test-Path $PidFile) {
        $savedPid = [int](Get-Content $PidFile -ErrorAction SilentlyContinue)
        if ($savedPid -gt 0 -and (Get-Process -Id $savedPid -ErrorAction SilentlyContinue)) {
            if ($pids -notcontains $savedPid) {
                $pids += $savedPid
            }
        }
    }
    return $pids
}

function Stop-GameServer {
    $pids = Get-ServerProcessIds
    if ($pids.Count -eq 0) {
        Write-Host "[DeeJang Town] No game server is currently running on port $Port." -ForegroundColor Yellow
        if (Test-Path $PidFile) { Remove-Item $PidFile -Force }
        return
    }

    foreach ($procId in $pids) {
        Write-Host "[DeeJang Town] Stopping game server (PID: $procId)..." -ForegroundColor Cyan
        # Kill process tree so child node/vite processes exit cleanly
        & taskkill /PID $procId /T /F | Out-Null
    }

    if (Test-Path $PidFile) { Remove-Item $PidFile -Force }
    Start-Sleep -Milliseconds 400
    Write-Host "[DeeJang Town] Game server stopped cleanly." -ForegroundColor Green
}

function Start-GameServer {
    $existing = Get-ServerProcessIds
    if ($existing.Count -gt 0) {
        Write-Host "[DeeJang Town] Game server is already running at $Url" -ForegroundColor Green
        Start-Process $Url
        return
    }

    if (-not (Test-Path (Join-Path $ProjectDir "node_modules"))) {
        Write-Host "[DeeJang Town] Installing dependencies (npm install)..." -ForegroundColor Yellow
        Push-Location $ProjectDir
        & npm install
        Pop-Location
    }

    Write-Host "[DeeJang Town] Starting 3D game server on port $Port..." -ForegroundColor Cyan
    $proc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev" `
        -WorkingDirectory $ProjectDir `
        -WindowStyle Minimized `
        -PassThru

    Set-Content -Path $PidFile -Value $proc.Id

    # Wait for server to listen (up to 15 seconds)
    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 500
        $listen = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        if ($listen) {
            $ready = $true
            break
        }
    }

    if ($ready) {
        Write-Host "[DeeJang Town] Server ready! Opening $Url ..." -ForegroundColor Green
        Start-Process $Url
    } else {
        Write-Host "[DeeJang Town] Server is still starting. Open $Url manually in a moment." -ForegroundColor Yellow
    }
}

function Show-Status {
    $pids = Get-ServerProcessIds
    if ($pids.Count -gt 0) {
        Write-Host "[DeeJang Town] RUNNING at $Url (PID: $($pids -join ', '))" -ForegroundColor Green
    } else {
        Write-Host "[DeeJang Town] STOPPED (port $Port is free)" -ForegroundColor Yellow
    }
}

switch ($Action) {
    "start"   { Start-GameServer }
    "stop"    { Stop-GameServer }
    "restart" { Stop-GameServer; Start-GameServer }
    "status"  { Show-Status }
}
