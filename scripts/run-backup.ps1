param([string]$NodePath)
$ErrorActionPreference = "Stop"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$LogDirectory = Join-Path $ProjectRoot "logs\backups"
$BackupScript = Join-Path $ProjectRoot "scripts\backup-mongodb-drive.js"
New-Item -ItemType Directory -Path $LogDirectory -Force | Out-Null
$LogFile = Join-Path $LogDirectory ("backup-" + (Get-Date -Format "yyyy-MM-dd") + ".log")
function Write-Log([string]$Message) {
  Add-Content -LiteralPath $LogFile -Value ("[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] " + $Message) -Encoding UTF8
}
try {
  Set-Location -LiteralPath $ProjectRoot
  if ([string]::IsNullOrWhiteSpace($NodePath)) {
    $NodeCommand = Get-Command node.exe -ErrorAction Stop
    $NodePath = $NodeCommand.Source
  }
  if (-not (Test-Path -LiteralPath $NodePath -PathType Leaf)) { throw "No se encontró node.exe en: $NodePath" }
  if (-not (Test-Path -LiteralPath $BackupScript -PathType Leaf)) { throw "No se encontró el script de backup: $BackupScript" }
  $MongoDump = Get-Command mongodump.exe -ErrorAction SilentlyContinue
  if (-not $MongoDump) { $MongoDump = Get-Command mongodump -ErrorAction SilentlyContinue }
  if (-not $MongoDump) { throw "No se encontró mongodump. Instalá MongoDB Database Tools y agregá su carpeta bin al PATH." }
  Write-Log "INICIO del respaldo automático."
  Write-Log ("Proyecto: " + $ProjectRoot)
  Write-Log ("Node.js: " + $NodePath)
  Write-Log ("mongodump: " + $MongoDump.Source)
  & $NodePath $BackupScript 2>&1 | ForEach-Object {
    $line = [string]$_
    Write-Log $line
    Write-Output $line
  }
  $ExitCode = $LASTEXITCODE
  if ($ExitCode -ne 0) { throw "El proceso de respaldo terminó con código $ExitCode." }
  Write-Log "RESULTADO: respaldo completado correctamente."
  exit 0
}
catch {
  Write-Log ("ERROR: " + $_.Exception.Message)
  Write-Error $_
  exit 1
}
finally {
  Get-ChildItem -LiteralPath $LogDirectory -Filter "backup-*.log" -File -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-60) } |
    Remove-Item -Force -ErrorAction SilentlyContinue
}
