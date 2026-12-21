"""Loopback-only neural retrieval, shared by the event service workers."""

import os
from functools import lru_cache
from pathlib import Path
from threading import Lock

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI
from pydantic import BaseModel, Field
from tokenizers import Tokenizer

os.environ["TOKENIZERS_PARALLELISM"] = "false"
directory = Path(os.environ.get("TICKETON_MODEL_DIR", "embedding"))
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
session = ort.InferenceSession(
    str(directory / "model.onnx"), options, providers=["CPUExecutionProvider"]
)
tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
tokenizer.enable_truncation(max_length=96)
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
lock = Lock()


class Match(BaseModel):
    turns: list[str] = Field(min_length=1, max_length=5)
    choices: list[list[str]] = Field(min_length=1, max_length=16)


def encode(value):
    # Each sample is encoded separately, without padding. Mean-pool non-padding tokens.
    row = tokenizer.encode(value[:340])
    values = {
        "input_ids": row.ids,
        "attention_mask": row.attention_mask,
        "token_type_ids": row.type_ids,
    }
    inputs = {
        spec.name: np.asarray([values[spec.name]], dtype=np.int64)
        for spec in session.get_inputs()
    }
    tokens = session.run(None, inputs)[0][0]
    pooled = tokens.mean(axis=0)
    return pooled / max(float(np.linalg.norm(pooled)), 1e-8)


# Only catalogue descriptors may be cached. Never cache user messages.
catalog_vector = lru_cache(maxsize=512)(encode)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/rank")
def rank(request: Match):
    with lock:
        docs = [
            np.stack([catalog_vector(x) for x in variants[:6]])
            for variants in request.choices
        ]
        scores = np.zeros(len(docs))
        weight = 1.0
        for turn in reversed(request.turns):
            vector = encode(turn)
            values = np.array([float((doc @ vector).max()) for doc in docs])
            # Earlier context remains useful when a new message is just a budget or group size.
            scores += weight * (values - values.min())
            weight *= 0.54
        return {"order": np.argsort(-scores, kind="stable").tolist()}
