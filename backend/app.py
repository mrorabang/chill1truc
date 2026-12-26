from __future__ import annotations

import importlib.util
import json
import shutil
import subprocess
import sys
import threading
import uuid
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from engine.audio_processor import clean_song_title, probe_duration
from engine.presets import (
    AUDIO_EFFECTS,
    BACKEND_DIR,
    EFFECTS,
    FONTS,
    FONTS_DIR,
    MOTION_EFFECTS,
    OUTPUTS_DIR,
    STORAGE_DIR,
    UPLOADS_DIR,
)
from engine import custom_effects, song_history, tiktok_client
from engine.video_builder import (
    RenderJobState,
    check_nvenc_available,
    get_encoder_label,
    run_render_job,
)

FRONTEND_DIR = BACKEND_DIR.parent / "frontend"

app = FastAPI(title="Chill 1 Trúc Platform", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static assets
app.mount("/assets/fonts", StaticFiles(directory=str(FONTS_DIR)), name="fonts")
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

_JOBS: Dict[str, RenderJobState] = {}
_JOBS_LOCK = threading.Lock()

_ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
_ALLOWED_VIDEO_EXTS = {".mp4", ".webm", ".mov", ".mkv"}
_ALLOWED_AUDIO_EXTS = {".mp3", ".m4a", ".wav", ".flac", ".ogg", ".opus", ".aac"}


class ElementStyle(BaseModel):
    enabled: bool = True
    x: float = 0.5
    y: float = 0.45
    font: str = "dancing_script"
    fontSize: float = 96
    color: str = "#FFFFFF"
    opacity: float = 1.0
    shadow: bool = True
    align: str = "center"
    maxWidth: float = 0.78
    bgOpacity: float = 0.0
    bgStyle: str = "soft"
    highlightActive: bool = False
    globalText: str = ""
    text: str = ""


class LogoStyle(BaseModel):
    enabled: bool = False
    fileName: Optional[str] = None
    x: float = 0.90
    y: float = 0.11
    size: float = 120
    opacity: float = 0.9
    shadow: bool = False


class TrackPayload(BaseModel):
    fileName: str
    title: str
    lyrics: str = ""


class YouTubeImportRequest(BaseModel):
    url: str


class TrimAudioRequest(BaseModel):
    fileName: str
    startSec: float = Field(ge=0.0)
    endSec: float = Field(gt=0.0)


class RenderRequest(BaseModel):
    outputName: str = "chill_1_truc"
    format: str = "youtube_16_9"  # youtube_16_9 | tiktok_9_16
    resolution: str = "1080p"     # 720p | 1080p | 1440p | 2160p
    fps: int = Field(default=30, ge=24, le=60)
    quality: str = "high"         # balanced | high | ultra
    audioBitrate: Optional[str] = None
    backgroundFileName: str
    backgroundType: str = "image"  # image | video
    effect: str = "vintage_film"
    effectIntensity: float = Field(default=0.45, ge=0.0, le=1.0)
    motionEffect: str = "none"
    motionIntensity: float = Field(default=0.6, ge=0.0, le=1.0)
    backgroundBlur: float = Field(default=0.0, ge=0.0, le=30.0)
    backgroundDim: float = Field(default=0.0, ge=0.0, le=0.95)
    audioEffect: str = "none"
    videoFadeSeconds: float = Field(default=0.0, ge=0.0, le=8.0)
    crossfadeSeconds: float = Field(default=0.0, ge=0.0, le=8.0)
    normalizeAudio: bool = True
    title: ElementStyle = Field(default_factory=lambda: ElementStyle(x=0.5, y=0.44, font="dancing_script", fontSize=96))
    lyrics: ElementStyle = Field(default_factory=lambda: ElementStyle(enabled=False, x=0.5, y=0.63, font="lora_italic", fontSize=34))
    tracklist: ElementStyle = Field(default_factory=lambda: ElementStyle(enabled=True, x=0.5, y=0.87, font="playfair_italic", fontSize=26))
    channelName: ElementStyle = Field(default_factory=lambda: ElementStyle(enabled=False, x=0.12, y=0.09, font="be_vietnam", fontSize=28, opacity=0.88, text="@chill1truc"))
    logo: LogoStyle = Field(default_factory=LogoStyle)
    tracks: List[TrackPayload]


def _safe_upload_path(filename: str) -> Path:
    clean = Path(filename).name
    path = UPLOADS_DIR / clean
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy tệp đã tải lên: {clean}")
    return path


@app.get("/")
def serve_index():
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        raise HTTPException(status_code=404, detail="Frontend index.html not found")
    return FileResponse(
        index_path,
        headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
    )


@app.get("/api/config")
def get_config():
    custom = custom_effects.list_custom_effects()
    return {
        "fonts": list(FONTS.values()),
        "effects": list(EFFECTS.values()) + custom["colorEffects"],
        "motionEffects": list(MOTION_EFFECTS.values()) + custom["motionEffects"],
        "audioEffects": list(AUDIO_EFFECTS.values()),
        "nvenc": check_nvenc_available(),
        "encoderLabel": get_encoder_label(),
        "ffmpegInstalled": shutil.which("ffmpeg") is not None and shutil.which("ffprobe") is not None,
    }


@app.post("/api/upload/background")
async def upload_background(file: UploadFile = File(...)):
    orig_name = file.filename or "background"
    ext = Path(orig_name).suffix.lower()
    if ext in _ALLOWED_IMAGE_EXTS:
        media_type = "image"
    elif ext in _ALLOWED_VIDEO_EXTS:
        media_type = "video"
    else:
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng nền '{ext}' chưa hỗ trợ. Hãy chọn ảnh (JPG, PNG, WebP) hoặc clip (MP4, WebM, MOV).",
        )

    stored_name = f"bg_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOADS_DIR / stored_name
    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    duration: Optional[float] = None
    if media_type == "video":
        try:
            duration = probe_duration(dest)
        except Exception:
            duration = None

    return {
        "fileName": stored_name,
        "originalName": orig_name,
        "mediaType": media_type,
        "duration": round(duration, 2) if duration else None,
        "url": f"/api/uploads/{stored_name}",
    }


@app.post("/api/upload/logo")
async def upload_logo(file: UploadFile = File(...)):
    orig_name = file.filename or "logo.png"
    ext = Path(orig_name).suffix.lower()
    if ext not in _ALLOWED_IMAGE_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng logo '{ext}' chưa hỗ trợ. Hãy chọn PNG (khuyên dùng nền trong suốt), WebP hoặc JPG.",
        )

    stored_name = f"logo_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOADS_DIR / stored_name
    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    return {
        "fileName": stored_name,
        "originalName": orig_name,
        "url": f"/api/uploads/{stored_name}",
    }


@app.post("/api/upload/audio")
async def upload_audio(file: UploadFile = File(...)):
    orig_name = file.filename or "track.mp3"
    ext = Path(orig_name).suffix.lower()
    if ext not in _ALLOWED_AUDIO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng nhạc '{ext}' chưa hỗ trợ. Hỗ trợ: MP3, M4A, WAV, FLAC, OGG, OPUS.",
        )

    stored_name = f"aud_{uuid.uuid4().hex[:10]}{ext}"
    dest = UPLOADS_DIR / stored_name
    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        duration = probe_duration(dest)
    except Exception as exc:
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"Không đọc được file âm thanh: {exc}") from exc

    return {
        "fileName": stored_name,
        "originalName": orig_name,
        "cleanTitle": clean_song_title(orig_name),
        "duration": round(duration, 3),
        "url": f"/api/uploads/{stored_name}",
    }


@app.get("/api/youtube/search")
def search_youtube(q: str = "", limit: int = 6):
    query = (q or "").strip()
    if not query:
        return {"results": []}
    if importlib.util.find_spec("yt_dlp") is None:
        raise HTTPException(
            status_code=400,
            detail="Chưa cài yt-dlp trên máy. Chạy lệnh: pip install -U yt-dlp",
        )
    safe_limit = max(1, min(12, int(limit)))
    cmd = [
        sys.executable,
        "-m",
        "yt_dlp",
        "--dump-json",
        "--flat-playlist",
        "--no-warnings",
        f"ytsearch{safe_limit}:{query}",
    ]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
            check=False,
        )
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail="Tìm kiếm YouTube quá thời gian chờ.") from exc

    results = []
    for line in (proc.stdout or "").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except Exception:
            continue
        vid_id = item.get("id")
        if not vid_id:
            continue
        thumbs = item.get("thumbnails") or []
        thumb_url = (
            thumbs[-1].get("url")
            if thumbs and isinstance(thumbs[-1], dict)
            else f"https://i.ytimg.com/vi/{vid_id}/mqdefault.jpg"
        )
        results.append(
            {
                "id": vid_id,
                "title": item.get("title") or "Không tiêu đề",
                "channel": item.get("channel") or item.get("uploader") or "",
                "duration": item.get("duration"),
                "url": item.get("url") or f"https://www.youtube.com/watch?v={vid_id}",
                "thumbnail": thumb_url,
            }
        )

    return {"results": results}


@app.post("/api/upload/youtube")
def upload_from_youtube(req: YouTubeImportRequest):
    url = (req.url or "").strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(
            status_code=400,
            detail="Link YouTube không hợp lệ. Hãy dán đầy đủ URL bắt đầu bằng https://",
        )
    if importlib.util.find_spec("yt_dlp") is None:
        raise HTTPException(
            status_code=400,
            detail="Chưa cài yt-dlp trên máy. Chạy lệnh: pip install -U yt-dlp",
        )
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        raise HTTPException(
            status_code=400,
            detail="Chưa cài FFmpeg/ffprobe trên máy. Cài bằng: winget install Gyan.FFmpeg",
        )

    tmp_dir = UPLOADS_DIR / f"_yt_{uuid.uuid4().hex[:8]}"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    try:
        base_cmd = [
            sys.executable,
            "-m",
            "yt_dlp",
            "--no-warnings",
            "--ignore-errors",
            "--rm-cache-dir",
            "--force-ipv4",
            "--retries",
            "3",
            "--fragment-retries",
            "3",
            "--playlist-end",
            "20",
            "-f",
            "bestaudio[ext=m4a]/bestaudio/best",
            "-x",
            "--audio-format",
            "mp3",
            "--audio-quality",
            "192K",
            "--write-info-json",
            "-o",
            str(tmp_dir / "%(autonumber)03d_%(id)s.%(ext)s"),
        ]

        # Try alternate player clients to avoid YouTube HTTP 403 Forbidden
        strategies = [
            ["--extractor-args", "youtube:player_client=android_vr,web_safari"],
            ["--extractor-args", "youtube:player_client=tv,android"],
            ["--extractor-args", "youtube:player_client=ios,mweb"],
            [],
        ]

        last_err_tail = []
        mp3_files = []
        for extra_args in strategies:
            proc = subprocess.run(
                [*base_cmd, *extra_args, url],
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=600,
                check=False,
            )
            mp3_files = sorted(tmp_dir.glob("*.mp3"))
            if mp3_files:
                break
            last_err_tail = (proc.stderr or proc.stdout or "").strip().splitlines()[-4:]
            print("[yt-dlp retry]", extra_args, "=>", " | ".join(last_err_tail))

        if not mp3_files:
            raise HTTPException(
                status_code=400,
                detail=(
                    "YouTube chặn tải (HTTP 403). Hãy chạy 'pip install -U yt-dlp' để cập nhật bản mới nhất. "
                    + (" | ".join(last_err_tail[-2:]) if last_err_tail else "")
                ),
            )

        imported = []
        for mp3_path in mp3_files:
            raw_title = mp3_path.stem
            info_path = mp3_path.with_suffix(".info.json")
            if info_path.exists():
                try:
                    meta = json.loads(info_path.read_text(encoding="utf-8"))
                    if meta.get("title"):
                        raw_title = str(meta["title"])
                except Exception:
                    pass

            stored_name = f"aud_{uuid.uuid4().hex[:10]}.mp3"
            dest = UPLOADS_DIR / stored_name
            shutil.move(str(mp3_path), str(dest))

            try:
                duration = probe_duration(dest)
            except Exception:
                dest.unlink(missing_ok=True)
                continue

            safe_display = clean_song_title(raw_title)
            imported.append(
                {
                    "fileName": stored_name,
                    "originalName": f"{safe_display}.mp3",
                    "cleanTitle": safe_display,
                    "duration": round(duration, 3),
                    "url": f"/api/uploads/{stored_name}",
                }
            )

        if not imported:
            raise HTTPException(status_code=400, detail="Không đọc được file MP3 sau khi tải.")

        return {"tracks": imported}
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(status_code=504, detail="Tải YouTube quá thời gian chờ (10 phút).") from exc
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


@app.post("/api/audio/trim")
def trim_audio(req: TrimAudioRequest):
    src = _safe_upload_path(req.fileName)
    if shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
        raise HTTPException(
            status_code=400,
            detail="Chưa cài FFmpeg/ffprobe trên máy. Cài bằng: winget install Gyan.FFmpeg",
        )

    full_dur = probe_duration(src)
    start_s = max(0.0, float(req.startSec))
    end_s = min(full_dur, float(req.endSec))
    if end_s - start_s < 0.5:
        raise HTTPException(
            status_code=400,
            detail="Đoạn cắt phải dài tối thiểu 0.5 giây.",
        )

    stored_name = f"aud_{uuid.uuid4().hex[:10]}.mp3"
    dest = UPLOADS_DIR / stored_name

    # Put -ss / -to after -i for frame/sample-accurate trimming
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(src),
        "-ss",
        f"{start_s:.3f}",
        "-to",
        f"{end_s:.3f}",
        "-vn",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "192k",
        str(dest),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)
    if proc.returncode != 0 or not dest.exists():
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=500, detail=f"Lỗi cắt MP3: {proc.stderr[-300:]}")

    new_dur = probe_duration(dest)
    return {
        "fileName": stored_name,
        "duration": round(new_dur, 3),
        "url": f"/api/uploads/{stored_name}",
    }


@app.api_route("/api/uploads/{file_name}", methods=["GET", "HEAD"])
def get_uploaded_file(file_name: str):
    path = _safe_upload_path(file_name)
    return FileResponse(path)


_SESSION_FILE = STORAGE_DIR / "last_session.json"
_SESSION_LOCK = threading.Lock()


@app.get("/api/session")
def get_saved_session():
    with _SESSION_LOCK:
        if not _SESSION_FILE.exists():
            return {"session": None}
        try:
            data = json.loads(_SESSION_FILE.read_text(encoding="utf-8"))
            return {"session": data}
        except Exception:
            return {"session": None}


@app.post("/api/session")
def save_session_state(payload: Dict):
    with _SESSION_LOCK:
        tmp = _SESSION_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
        tmp.replace(_SESSION_FILE)
    return {"ok": True}


@app.delete("/api/session")
def delete_saved_session():
    with _SESSION_LOCK:
        if _SESSION_FILE.exists():
            _SESSION_FILE.unlink(missing_ok=True)
    return {"ok": True}


@app.post("/api/render")
def start_render(req: RenderRequest):
    if not req.tracks:
        raise HTTPException(status_code=400, detail="Cần ít nhất 1 bài nhạc để xuất video.")

    bg_path = _safe_upload_path(req.backgroundFileName)
    resolved_tracks = []
    for t in req.tracks:
        track_path = _safe_upload_path(t.fileName)
        resolved_tracks.append(
            {
                "filePath": str(track_path),
                "title": t.title,
                "lyrics": t.lyrics,
            }
        )

    job_id = uuid.uuid4().hex[:12]
    job = RenderJobState(job_id=job_id)
    with _JOBS_LOCK:
        _JOBS[job_id] = job

    logo_dict = req.logo.model_dump()
    if req.logo.enabled and req.logo.fileName:
        logo_path = _safe_upload_path(req.logo.fileName)
        logo_dict["filePath"] = str(logo_path)
    else:
        logo_dict["filePath"] = None

    payload = {
        "outputName": req.outputName,
        "format": req.format,
        "resolution": req.resolution,
        "fps": req.fps,
        "quality": req.quality,
        "audioBitrate": req.audioBitrate,
        "backgroundPath": str(bg_path),
        "backgroundType": req.backgroundType,
        "effect": req.effect,
        "effectIntensity": req.effectIntensity,
        "motionEffect": req.motionEffect,
        "motionIntensity": req.motionIntensity,
        "backgroundBlur": req.backgroundBlur,
        "backgroundDim": req.backgroundDim,
        "audioEffect": req.audioEffect,
        "videoFadeSeconds": req.videoFadeSeconds,
        "crossfadeSeconds": req.crossfadeSeconds,
        "normalizeAudio": req.normalizeAudio,
        "title": req.title.model_dump(),
        "lyrics": req.lyrics.model_dump(),
        "tracklist": req.tracklist.model_dump(),
        "channelName": req.channelName.model_dump(),
        "logo": logo_dict,
        "tracks": resolved_tracks,
    }

    worker = threading.Thread(target=run_render_job, args=(job, payload), daemon=True)
    worker.start()

    return {"jobId": job_id}


@app.get("/api/render/{job_id}")
def get_render_status(job_id: str):
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tiến trình render.")
    return job.to_dict()


@app.post("/api/render/{job_id}/cancel")
def cancel_render(job_id: str):
    with _JOBS_LOCK:
        job = _JOBS.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tiến trình render.")
    job.cancel_requested = True
    if job.process and job.process.poll() is None:
        job.process.terminate()
    return {"ok": True}


@app.get("/api/outputs/{file_name}")
def download_output(file_name: str):
    clean = Path(file_name).name
    path = OUTPUTS_DIR / clean
    if not path.exists() or not path.is_file():
        raise HTTPException(status_code=404, detail="Không tìm thấy video đầu ra.")
    return FileResponse(path, filename=clean, media_type="video/mp4")


# =========================================================================
# TikTok Developer OAuth & Inbox Upload API
# =========================================================================
_TIKTOK_UPLOADS: Dict[str, tiktok_client.TikTokUploadJob] = {}
_TIKTOK_UPLOADS_LOCK = threading.Lock()


class TikTokConfigRequest(BaseModel):
    clientKey: str = ""
    clientSecret: str = ""
    redirectUri: str = ""


class TikTokAuthUrlRequest(BaseModel):
    redirectUri: Optional[str] = None


class TikTokExchangeRequest(BaseModel):
    codeOrUrl: str
    state: Optional[str] = None


class TikTokUploadRequest(BaseModel):
    fileName: str


@app.get("/api/tiktok/status")
def tiktok_status():
    return tiktok_client.get_public_status()


@app.post("/api/tiktok/config")
def tiktok_save_config(req: TikTokConfigRequest):
    return tiktok_client.save_config(req.clientKey, req.clientSecret, req.redirectUri)


@app.post("/api/tiktok/auth-url")
def tiktok_auth_url(req: TikTokAuthUrlRequest):
    try:
        url, state = tiktok_client.create_auth_url(req.redirectUri)
        return {"authUrl": url, "state": state}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/tiktok/callback", response_class=HTMLResponse)
def tiktok_oauth_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    error_description: Optional[str] = None,
):
    if error:
        msg = error_description or error
        payload = json.dumps({"type": "tiktok_auth_done", "ok": False, "error": msg}, ensure_ascii=False)
        return HTMLResponse(
            f"""<!doctype html><html lang="vi"><body style="background:#0f0f13;color:#f5f5f7;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0">
            <div style="text-align:center;max-width:420px;padding:24px">
              <h3 style="color:#ff5c8a">Kết nối TikTok thất bại</h3>
              <p>{msg}</p>
              <script>try{{window.opener&&window.opener.postMessage({payload},'*');}}catch(e){{}}</script>
            </div></body></html>""",
            status_code=200,
        )

    if not code:
        raise HTTPException(status_code=400, detail="Thiếu mã code từ TikTok.")

    try:
        st = tiktok_client.exchange_code(code, state)
        payload = json.dumps({"type": "tiktok_auth_done", "ok": True, "status": st}, ensure_ascii=False)
        return HTMLResponse(
            f"""<!doctype html><html lang="vi"><body style="background:#0f0f13;color:#f5f5f7;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0">
            <div style="text-align:center;max-width:420px;padding:24px">
              <h3 style="color:#4ade80">Đã kết nối TikTok thành công!</h3>
              <p>Cửa sổ này sẽ tự đóng sau 1 giây...</p>
              <script>try{{window.opener&&window.opener.postMessage({payload},'*');}}catch(e){{}}setTimeout(()=>window.close(),900);</script>
            </div></body></html>""",
            status_code=200,
        )
    except Exception as exc:
        msg = str(exc)
        payload = json.dumps({"type": "tiktok_auth_done", "ok": False, "error": msg}, ensure_ascii=False)
        return HTMLResponse(
            f"""<!doctype html><html lang="vi"><body style="background:#0f0f13;color:#f5f5f7;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0">
            <div style="text-align:center;max-width:440px;padding:24px">
              <h3 style="color:#ff5c8a">Lỗi đổi Token TikTok</h3>
              <p>{msg}</p>
              <script>try{{window.opener&&window.opener.postMessage({payload},'*');}}catch(e){{}}</script>
            </div></body></html>""",
            status_code=200,
        )


@app.post("/api/tiktok/exchange")
def tiktok_manual_exchange(req: TikTokExchangeRequest):
    try:
        return tiktok_client.exchange_code(req.codeOrUrl, req.state)
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/tiktok/disconnect")
def tiktok_disconnect():
    return tiktok_client.disconnect()


@app.post("/api/tiktok/upload-inbox")
def tiktok_upload_inbox(req: TikTokUploadRequest):
    clean = Path(req.fileName).name
    video_path = OUTPUTS_DIR / clean
    if not video_path.exists() or not video_path.is_file():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy video: {clean}")

    upload_id = uuid.uuid4().hex[:12]
    job = tiktok_client.TikTokUploadJob(upload_id=upload_id, file_name=clean)
    with _TIKTOK_UPLOADS_LOCK:
        _TIKTOK_UPLOADS[upload_id] = job

    worker = threading.Thread(target=tiktok_client.run_inbox_upload_job, args=(job, video_path), daemon=True)
    worker.start()
    return {"uploadId": upload_id}


@app.get("/api/tiktok/upload/{upload_id}")
def tiktok_upload_status(upload_id: str):
    with _TIKTOK_UPLOADS_LOCK:
        job = _TIKTOK_UPLOADS.get(upload_id)
    if not job:
        raise HTTPException(status_code=404, detail="Không tìm thấy tiến trình gửi TikTok.")
    return job.to_dict()


# =========================================================================
# Rendered Song History & Excel Export (.xlsx)
# =========================================================================
@app.get("/api/history")
def get_song_history():
    items = song_history.list_history()
    return {"items": items, "total": len(items)}


@app.delete("/api/history/{entry_id}")
def delete_song_history_item(entry_id: str):
    ok = song_history.delete_history_item(entry_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy mục lịch sử.")
    return {"ok": True}


@app.delete("/api/history")
def clear_song_history():
    song_history.clear_history()
    return {"ok": True}


@app.get("/api/history/export.xlsx")
def export_song_history_excel():
    xlsx_bytes = song_history.build_history_xlsx_bytes()
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": 'attachment; filename="Lich_Su_Bai_Hat_Chill_1_Truc.xlsx"',
            "Cache-Control": "no-store",
        },
    )


# =========================================================================
# Custom User-Created Effects (Static Color & Animated Motion)
# =========================================================================
class CreateCustomEffectRequest(BaseModel):
    kind: str  # "color" | "motion"
    label: str
    description: str = ""
    params: Dict = Field(default_factory=dict)


@app.get("/api/custom-effects")
def get_custom_effects():
    return custom_effects.list_custom_effects()


@app.post("/api/custom-effects")
def add_custom_effect(req: CreateCustomEffectRequest):
    try:
        item = custom_effects.create_custom_effect(req.kind, req.label, req.description, req.params)
        return item
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/custom-effects/{effect_id}")
def remove_custom_effect(effect_id: str):
    ok = custom_effects.delete_custom_effect(effect_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Không tìm thấy hiệu ứng tùy chỉnh.")
    return {"ok": True}
