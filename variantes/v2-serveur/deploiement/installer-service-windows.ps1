# Installe le serveur V2 comme service Windows avec NSSM (https://nssm.cc), une fois, en administrateur :
#   powershell -File installer-service-windows.ps1 -Racine D:\application -Port 3000
# La racine contient : application\ (le code déployé), donnees\ (la base, ses sauvegardes), versions\, arrivee\.
param(
  [Parameter(Mandatory = $true)][string]$Racine,
  [int]$Port = 3000,
  [string]$Service = 'application',
  [string]$Nssm = 'nssm'
)
$ErrorActionPreference = 'Stop'
foreach ($d in 'application', 'donnees', 'versions', 'arrivee') { New-Item -ItemType Directory -Force -Path (Join-Path $Racine $d) | Out-Null }
$npm = (Get-Command npm.cmd).Source
& $Nssm install $Service $npm 'run serveur'
& $Nssm set $Service AppDirectory (Join-Path $Racine 'application')
& $Nssm set $Service AppEnvironmentExtra "PORT=$Port" "DOSSIER_DONNEES=$(Join-Path $Racine 'donnees')" 'SAUVEGARDES_CONSERVEES=14'
& $Nssm set $Service Start SERVICE_AUTO_START
Write-Output "Service $Service installé. Déployez une première version (npm run deployer), puis : Start-Service $Service"
