@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Installation du kit (une seule fois) ===
where node >nul 2>nul || goto pasdenode
call node tools\demarrer.mjs || goto erreur
where code >nul 2>nul && code .
pause
exit /b 0

:pasdenode
echo Node.js 20 ou plus est absent : il fait tourner le kit.
where winget >nul 2>nul || goto liennode
choice /m "L'installer maintenant"
if errorlevel 2 goto liennode
winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements || goto liennode
echo Installe. Fermez cette fenetre puis relancez demarrer.cmd.
pause
exit /b 1

:liennode
echo Installez la version LTS depuis https://nodejs.org puis relancez demarrer.cmd.
pause
exit /b 1

:erreur
echo.
echo Une etape a echoue ou un prerequis manque : lisez le message ci-dessus.
pause
exit /b 1
