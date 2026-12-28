param(
  [ValidatePattern("^(?:[01]\d|2[0-3]):[0-5]\d$")]
  [string]$Time = "03:00"
)
$ErrorActionPreference = "Stop"
$TaskName = "Sistema Calcos - Backup Google Drive"
$ProjectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Runner = Join-Path $PSScriptRoot "run-backup.ps1"
try {
  $NodeCommand = Get-Command node.exe -ErrorAction Stop
  $NodePath = $NodeCommand.Source
  if (-not (Test-Path -LiteralPath $Runner -PathType Leaf)) { throw "No se encontró el ejecutor de respaldos: $Runner" }
  $TimeParts = $Time.Split(":")
  $At = (Get-Date).Date.AddHours([int]$TimeParts[0]).AddMinutes([int]$TimeParts[1])
  $Trigger = New-ScheduledTaskTrigger -Daily -At $At
  $PowerShellPath = Join-Path $PSHOME "powershell.exe"
  $Arguments = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $Runner + '" -NodePath "' + $NodePath + '"'
  $Action = New-ScheduledTaskAction -Execute $PowerShellPath -Argument $Arguments -WorkingDirectory $ProjectRoot
  $Principal = New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
  $Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 15) -ExecutionTimeLimit (New-TimeSpan -Hours 2) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
  Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Principal $Principal -Settings $Settings -Description "Crea un respaldo cifrado de MongoDB Atlas y lo sube a Google Drive todos los días." -Force | Out-Null
  Write-Host ""
  Write-Host "Tarea programada correctamente." -ForegroundColor Green
  Write-Host ("Nombre: " + $TaskName)
  Write-Host ("Horario diario: " + $Time)
  Write-Host ("Proyecto: " + $ProjectRoot)
  Write-Host ("Node.js: " + $NodePath)
  Write-Host ""
  Write-Host "Para probarla ahora, ejecutá:"
  Write-Host ('Start-ScheduledTask -TaskName "' + $TaskName + '"')
  Write-Host ""
  Write-Host "Para ver el resultado:"
  Write-Host ('Get-ScheduledTaskInfo -TaskName "' + $TaskName + '"')
  Write-Host ""
  Write-Host ("Los registros se guardan en: " + (Join-Path $ProjectRoot "logs\backups"))
}
catch {
  Write-Error ("No se pudo instalar la tarea: " + $_.Exception.Message)
  exit 1
}
