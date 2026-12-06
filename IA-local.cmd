@echo off
cd /d "%~dp0"
set "OLLAMA_API_BASE=http://127.0.0.1:11434"
"%USERPROFILE%\.local\bin\aider.exe" --model ollama_chat/qwen2.5-coder:1.5b --chat-mode ask --map-tokens 0 --no-auto-commits --no-analytics --no-check-update %*
