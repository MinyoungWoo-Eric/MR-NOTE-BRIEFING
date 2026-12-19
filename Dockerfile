# Hugging Face Space (Docker SDK) · MeloTTS-Korean (MIT) · free CPU Basic
FROM python:3.9-slim
RUN apt-get update && apt-get install -y --no-install-recommends git build-essential libsndfile1 \
    && rm -rf /var/lib/apt/lists/*
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
WORKDIR /home/user/app
RUN git clone --depth 1 https://github.com/myshell-ai/MeloTTS.git \
    && pip install --no-cache-dir --user -e ./MeloTTS fastapi==0.110.3 uvicorn==0.29.0 \
    && python -m unidic download
# Bake the Korean model and its BERT into the image so the first request does not download them.
RUN python -c "from melo.api import TTS; TTS(language='KR', device='cpu')"
COPY --chown=user app.py .
EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
