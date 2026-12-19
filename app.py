"""MR Note 음성 서버: POST /tts {"text": "..."} -> MP3 (MeloTTS-Korean, MIT)."""
import io
import os
import secrets

import soundfile as sf
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import Response
from melo.api import TTS
from pydantic import BaseModel

SECRET = os.environ.get("TTS_SECRET", "")  # Space Settings > Variables and secrets
model = TTS(language="KR", device="cpu")
SPEAKER = model.hps.data.spk2id["KR"]
RATE = model.hps.data.sampling_rate
app = FastAPI()


class Req(BaseModel):
    text: str
    speed: float = 1.0


@app.get("/")
def health():
    return {"ok": True, "model": "myshell-ai/MeloTTS-Korean"}


@app.post("/tts")
def tts(req: Req, authorization: str = Header("")):
    if not SECRET or not secrets.compare_digest(authorization, f"Bearer {SECRET}"):
        raise HTTPException(401, "unauthorized")
    text = req.text.strip()[:3000]
    if not text:
        raise HTTPException(400, "empty text")
    audio = model.tts_to_file(text, SPEAKER, None, speed=min(max(req.speed, 0.5), 2.0), quiet=True)
    buf = io.BytesIO()
    try:
        sf.write(buf, audio, RATE, format="MP3")  # needs libsndfile >= 1.1 (bundled with soundfile >= 0.12)
        kind = "audio/mpeg"
    except Exception:  # older libsndfile: WAV is larger but always works
        buf = io.BytesIO()
        sf.write(buf, audio, RATE, format="WAV")
        kind = "audio/wav"
    return Response(buf.getvalue(), media_type=kind)
