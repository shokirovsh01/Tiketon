param([string]$Directory = 'D:\Ticketon-AI')
$ErrorActionPreference = 'Stop'
$env:TICKETON_MODEL_DIR = (Resolve-Path "$Directory\embedding").Path
if (!(Test-Path "$env:TICKETON_MODEL_DIR\model.onnx") -or !(Test-Path "$env:TICKETON_MODEL_DIR\tokenizer.json")) { throw 'Missing MiniLM files' }
if (!(Get-NetTCPConnection -State Listen -LocalPort 19481 -ErrorAction SilentlyContinue)) {
    Start-Process -WindowStyle Hidden -FilePath "$Directory\inference\Scripts\python.exe" -WorkingDirectory $PSScriptRoot -ArgumentList '-m uvicorn ranker:app --host 127.0.0.1 --port 19481 --no-access-log' -RedirectStandardError "$Directory\rank.err"
}
if ((Test-Path "$Directory\runtime\llama-server.exe") -and (Test-Path "$Directory\Qwen3-0.6B-Q4_K_M.gguf") -and !(Get-NetTCPConnection -State Listen -LocalPort 19480 -ErrorAction SilentlyContinue)) {
    Start-Process -WindowStyle Hidden -FilePath "$Directory\runtime\llama-server.exe" -WorkingDirectory $Directory -ArgumentList '-m Qwen3-0.6B-Q4_K_M.gguf --alias ticketon-local --host 127.0.0.1 --port 19480 -c 2048 -t 3 -np 1 -b 128 -ub 64 --reasoning off --no-webui --sleep-idle-seconds 240' -RedirectStandardError "$Directory\service.err"
}
