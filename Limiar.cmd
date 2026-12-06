@echo off
cd /d "%~dp0"
set "LIMIAR_CODEX=C:\Program Files\WindowsApps\OpenAI.Codex_26.1201.5006.0_x64__2p2nqsd0c76g0\app\resources\codex.exe"
if not exist "%LIMIAR_CODEX%" for /f "delims=" %%P in ('powershell -NoProfile -Command "(Get-AppxPackage OpenAI.Codex).InstallLocation"') do set "LIMIAR_CODEX=%%P\app\resources\codex.exe"
if not exist "%LIMIAR_CODEX%" set "LIMIAR_CODEX=codex.exe"
for /f "delims=" %%P in ('powershell -NoProfile -Command "(Get-AppxPackage OpenAI.CodexPrimaryRuntime*).InstallLocation"') do set "PATH=%%P\dependencies\node\bin;%PATH%"
where node >nul 2>nul
if errorlevel 1 (
 "C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe" mesa.js
) else (
 node mesa.js
)
if errorlevel 1 pause

