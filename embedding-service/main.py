
from fastapi import FastAPI, HTTPException
from fastembed import TextEmbedding
from pydantic import BaseModel

app = FastAPI(title="Knowledge Assistant Embedding Service")

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"

# ONNX-backed embeddings; avoids PyTorch (often unavailable or conflicting on local Python).
model = TextEmbedding(MODEL_NAME)


class EmbedRequest(BaseModel):
    texts: list[str]


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "model": MODEL_NAME,
        "backend": "fastembed"
    }


@app.post("/embed")
def create_embeddings(request: EmbedRequest):
    if not request.texts:
        raise HTTPException(
            status_code=400,
            detail="At least one text is required"
        )

    if len(request.texts) > 100:
        raise HTTPException(
            status_code=400,
            detail="Maximum 100 texts per request"
        )

    vectors = list(model.embed(request.texts))
    if not vectors:
        raise HTTPException(status_code=500, detail="Embedding model returned no vectors")

    dimensions = len(vectors[0])
    embeddings = [vector.tolist() for vector in vectors]

    return {
        "model": MODEL_NAME,
        "dimensions": dimensions,
        "embeddings": embeddings
    }