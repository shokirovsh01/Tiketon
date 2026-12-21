FROM python:3.12-slim
WORKDIR /service
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
ARG MODEL=https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2/resolve/main
RUN mkdir embedding && cd embedding && python -c "from urllib.request import urlretrieve as get; get('$MODEL/onnx/model_quint8_avx2.onnx','model.onnx'); get('$MODEL/tokenizer.json','tokenizer.json')" && \
    echo '98a01d88b7de996cdea58c32ca71208c09968d143798814b2ea09d3439dc334f  model.onnx' | sha256sum -c - && \
    echo '2c3387be76557bd40970cec13153b3bbf80407865484b209e655e5e4729076b8  tokenizer.json' | sha256sum -c -
COPY ranker.py .
EXPOSE 19481
CMD ["uvicorn","ranker:app","--host","0.0.0.0","--port","19481","--no-access-log"]
