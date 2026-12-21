# Ticketon AI

Откройте /events/#assistant. Браузер хранит историю во вкладке и передаёт сервису событий до пяти последних запросов и до 16 идентификаторов предложений. MiniLM сравнивает смысл запросов с описаниями билетов. При недоступности модели работает обычный поиск. Дополнительная модель Qwen формулирует пояснение и может ошибаться. Цены и остатки сервер повторно проверяет в БД. Подбор ничего не бронирует.

## Windows, CPU с AVX2

Из каталога ai выполните в PowerShell

~~~powershell
python -m venv D:\Ticketon-AI\inference
D:\Ticketon-AI\inference\Scripts\python.exe -m pip install -r requirements.txt
~~~

Сохраните [tokenizer.json и onnx/model_quint8_avx2.onnx](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/tree/main) в D:\Ticketon-AI\embedding под именами tokenizer.json и model.onnx. По желанию распакуйте [llama.cpp Windows CPU](https://github.com/ggml-org/llama.cpp/releases/tag/b13565) в D:\Ticketon-AI\runtime и поместите [Qwen3-0.6B-Q4_K_M.gguf](https://huggingface.co/unsloth/Qwen3-0.6B-GGUF) в D:\Ticketon-AI. Запустите .\start.ps1 после перезагрузки компьютера. Проверка MiniLM доступна на http://127.0.0.1:19481/health.

Сервис событий на хосте использует http://127.0.0.1:19481/rank и http://127.0.0.1:19480/v1/chat/completions. В Docker Compose задайте TICKETON_RANK_URL и TICKETON_AI_URL для собственной закрытой сети. По умолчанию в Compose активен поиск. Не публикуйте порты моделей в интернете.
