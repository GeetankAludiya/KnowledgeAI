# Troubleshooting

| Symptom | What to inspect | Recovery |
| --- | --- | --- |
| Start script stops immediately | Missing .venv, npm packages or Ollama | Run setup.ps1 and read the first failing command. Use the supported Node and Python versions. |
| A service exits during startup | logs/backend.err.log, frontend.err.log or ollama.err.log | Check whether a different application owns that port. Stop only services you started. |
| Ollama appears online but a tag is missing | GET /api/health and the model names in Settings | Run setup_models.ps1 in the same checkout. Inspect the project-local model store and the active loopback port. |
| Searches are unusually slow | First load, model swapping or IPv6 fallback | Use 127.0.0.1 and keep one loaded model. Separate warm and cold performance measurements. |
| Document shows Reindex needed | Embedding count or model tag mismatch | Restore the embedding model, select it in Settings and reindex the source. |
| Website import fails | Final URL, content type, certificate chain and address validation | Supply a direct public text or HTML URL under 1 MB. Do not disable certificate verification. |
| Scanned PDF has no text | Is the PDF encrypted or entirely image-based? | Use a searchable export or install Poppler and Tesseract and enable OCR. Automatic OCR is limited to the first 20 pages of a fully image-based PDF. |
| Answer has no citation | Tool route, abstention or rejected draft | Check the execution path. Use the playground to verify source coverage and ask a more specific question. |
| Evaluation cannot start | Name and content hashes of the sample files | Import the complete fictional library. A fresh sample-only base avoids unrelated matches. |
| Browser has no history | Browser profile, local storage and origin | Return to the original browser and URL. A different origin has a separate bearer token. |
| Frontend cannot reach API | Backend health, Vite proxy and ALLOWED_ORIGINS | Start from the root using start.ps1. Use the loopback UI address and avoid mixed origins. |
| CI has no Ollama | Test marker selection | Use the offline test command. The live marker requires both local tags. |
| Memory error during an answer | Model size, available memory, context and generation settings | Close competing apps, reduce the context window and output limit, and use a smaller local model. |
| Docker app cannot find Ollama | Host gateway reachability and active model store | Verify host.docker.internal reaches the intended instance. Use the Windows launcher when the host service is loopback-only. |

If you need to recreate the Python environment, preserve storage and .env. Use the lockfile to build a new isolated environment first. Avoid deleting the original workspace or global Python installation.
