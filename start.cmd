@echo off
cd /d "%~dp0"
if not exist node_modules\.bin\tsx.cmd (
  call npm.cmd ci || exit /b 1
)
call npm.cmd start
