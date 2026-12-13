FROM python:3.12-slim
WORKDIR /workspace
COPY backend/requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt && useradd -m -u 10001 knowledge && mkdir -p storage && chown knowledge storage
COPY backend/app backend/app
COPY data/sample data/sample
COPY data/evaluation/questions.jsonl data/evaluation/questions.jsonl
USER knowledge
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=8s --start-period=25s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=6)"
CMD ["python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000"]
