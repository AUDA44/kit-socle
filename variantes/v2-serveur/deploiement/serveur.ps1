# Script du serveur (Windows), lancé par DEPLOIEMENT_COMMANDE (mode dossier) ou à la main :
#   powershell -File serveur.ps1 -Action mettre-a-jour -Racine D:\application -Version <version>
#   powershell -File serveur.ps1 -Action retour -Racine D:\application
# Redémarrage du service Windows (installé par installer-service-windows.ps1) : nom $Service (par défaut « application »).
# Les données (<racine>\donnees) ne sont jamais touchées ; le serveur les sauvegarde à chaque démarrage.
param(
  [Parameter(Mandatory = $true)][ValidateSet('mettre-a-jour', 'retour')][string]$Action,
  [Parameter(Mandatory = $true)][string]$Racine,
  [string]$Version = '',
  [string]$Service = 'application',
  [int]$Gardees = 5
)
$ErrorActionPreference = 'Stop'
Set-Location $Racine
foreach ($d in 'versions', 'donnees', 'arrivee') { New-Item -ItemType Directory -Force -Path $d | Out-Null }

if ($Action -eq 'mettre-a-jour') {
  if (-not $Version -or -not (Test-Path "arrivee\$Version")) { throw "arrivee\$Version introuvable" }
  Push-Location "arrivee\$Version"
  npm ci --omit=dev --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Installation des dépendances impossible : rien n'a été remplacé." }
  Pop-Location
  Stop-Service $Service -ErrorAction SilentlyContinue
  $ancienne = $null
  if (Test-Path application) { $ancienne = "versions\$(Get-Date -Format yyyyMMdd-HHmmss)-remplacee"; Move-Item application $ancienne }
  Move-Item "arrivee\$Version" application
  try { Start-Service $Service }
  catch {
    Write-Error "Redémarrage impossible : remise de la version précédente."
    if ($ancienne) { Remove-Item -Recurse -Force application; Move-Item $ancienne application; Start-Service $Service -ErrorAction SilentlyContinue }
    exit 1
  }
  Get-ChildItem versions | Sort-Object Name | Select-Object -SkipLast $Gardees | Remove-Item -Recurse -Force
  Write-Output "Version $Version installée."
}
else {
  $precedente = Get-ChildItem versions -Filter '*-remplacee' | Sort-Object Name | Select-Object -Last 1
  if (-not $precedente) { throw "Aucune version précédente dans $Racine\versions." }
  Stop-Service $Service -ErrorAction SilentlyContinue
  Move-Item application "versions\$(Get-Date -Format yyyyMMdd-HHmmss)-retiree"
  Move-Item $precedente.FullName application
  Start-Service $Service
  Write-Output "Version précédente ($($precedente.Name)) remise en service."
}
