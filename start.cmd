@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0"

where node >nul 2>nul
if not errorlevel 1 goto node_ready

set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if exist "%NODE_EXE%" goto node_ready

set "NODE_EXE=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe"
if not exist "%NODE_EXE%" (
  echo Node.js 24 not found. Install Node.js 24 and run: node server.mjs
  pause
  popd
  exit /b 1
)

:node_ready
if not exist "node_modules\express" (
  echo Dependencies are not installed. Run: pnpm install
  pause
  popd
  exit /b 1
)

if "%NODE_EXE%"=="" set "NODE_EXE=node"
"%NODE_EXE%" server.mjs
set "EXIT_CODE=%ERRORLEVEL%"
popd
if not "%EXIT_CODE%"=="0" pause
exit /b %EXIT_CODE%
