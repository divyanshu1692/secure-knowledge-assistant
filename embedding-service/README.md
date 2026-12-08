# Embedding service

Uses [FastEmbed](https://github.com/qdrant/fastembed) (ONNX) for `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions). No PyTorch required.

## Python version

Use **Python 3.12** (or 3.11). Python 3.13+ may lack `torch` / `onnxruntime` wheels on some platforms.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

## Docker

```bash
docker build -t ska-embeddings .
docker run --rm -p 8000:8000 ska-embeddings
```