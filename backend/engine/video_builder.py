from __future__ import annotations

import shutil
import subprocess
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .audio_processor import prepare_and_merge_audio
from .custom_effects import get_custom_color
from .overlay_renderer import SlideSegment, render_overlay_slides
from .particle_renderer import render_particle_alpha_loop, render_particle_bg_loop
from .presets import JOBS_DIR, OUTPUTS_DIR, get_dimensions, get_font_path
from .song_history import record_rendered_tracks


_ENCODER_INFO: Optional[Tuple[str, str, List[str]]] = None


def detect_best_encoder() -> Tuple[str, str, List[str]]:
    """
    Tests hardware H.264 encoders in priority order (NVENC -> Intel QSV -> AMD AMF -> CPU x264)
    and caches (codec_name, human_label, ffmpeg_vcodec_args).
    Never raises if FFmpeg is missing or not in PATH.
    """
    global _ENCODER_INFO
    if _ENCODER_INFO is not None:
        return _ENCODER_INFO

    if shutil.which("ffmpeg") is None:
        return ("libx264", "Chưa cài FFmpeg", ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "21"])

    candidates = [
        ("h264_nvenc", "GPU NVENC", ["-c:v", "h264_nvenc", "-preset", "p4", "-cq", "23"]),
        ("h264_qsv", "GPU Intel QSV", ["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", "23", "-look_ahead", "0"]),
        ("h264_amf", "GPU AMD AMF", ["-c:v", "h264_amf", "-quality", "speed", "-qp_i", "23", "-qp_p", "23"]),
    ]
    for codec, label, args in candidates:
        cmd = [
            "ffmpeg",
            "-y",
            "-f",
            "lavfi",
            "-i",
            "color=c=black:s=640x360:d=0.15",
            "-pix_fmt",
            "yuv420p",
            *args,
            "-f",
            "null",
            "-",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, text=True, check=False, timeout=15)
            if proc.returncode == 0:
                _ENCODER_INFO = (codec, label, args)
                return _ENCODER_INFO
        except Exception:
            continue

    _ENCODER_INFO = ("libx264", "CPU x264", ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "21"])
    return _ENCODER_INFO


def check_nvenc_available() -> bool:
    codec, _, _ = detect_best_encoder()
    return codec != "libx264"


def get_encoder_label() -> str:
    _, label, _ = detect_best_encoder()
    return label


def get_encoder_args(quality: str = "high") -> Tuple[str, str, List[str], str]:
    """
    Returns (codec_name, label, ffmpeg_vcodec_args, audio_bitrate) for the requested quality preset.
    Presets: 'balanced' (fast), 'high' (default, crisp), 'ultra' (studio quality).
    """
    codec, label, base_args = detect_best_encoder()
    q = quality if quality in ("balanced", "high", "ultra") else "high"
    if q == "balanced":
        return codec, label, list(base_args), "192k"

    if q == "ultra":
        preset_map = {
            "h264_nvenc": ["-c:v", "h264_nvenc", "-preset", "p7", "-rc", "vbr", "-cq", "15", "-b:v", "0", "-profile:v", "high", "-multipass", "qres"],
            "h264_qsv": ["-c:v", "h264_qsv", "-preset", "slow", "-global_quality", "15", "-look_ahead", "0", "-profile:v", "high"],
            "h264_amf": ["-c:v", "h264_amf", "-quality", "quality", "-qp_i", "15", "-qp_p", "15", "-profile:v", "high"],
            "libx264": ["-c:v", "libx264", "-preset", "slow", "-crf", "16", "-profile:v", "high"],
        }
        return codec, label, preset_map.get(codec, list(base_args)), "320k"

    # 'high'
    preset_map = {
        "h264_nvenc": ["-c:v", "h264_nvenc", "-preset", "p6", "-rc", "vbr", "-cq", "18", "-b:v", "0", "-profile:v", "high"],
        "h264_qsv": ["-c:v", "h264_qsv", "-preset", "medium", "-global_quality", "18", "-look_ahead", "0", "-profile:v", "high"],
        "h264_amf": ["-c:v", "h264_amf", "-quality", "quality", "-qp_i", "18", "-qp_p", "18", "-profile:v", "high"],
        "libx264": ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-profile:v", "high"],
    }
    return codec, label, preset_map.get(codec, list(base_args)), "320k"


def build_static_effect_filter(effect_id: str, intensity: float) -> str:
    """Color grading / shift / vignette filters that do NOT change frame-to-frame."""
    i = max(0.0, min(1.0, float(intensity)))
    if effect_id == "none" or i <= 0.01:
        return ""

    if effect_id == "vintage_film":
        sat = round(1.0 - 0.25 * i, 3)
        con = round(1.0 + 0.08 * i, 3)
        vig = round(0.2 + 0.55 * i, 3)
        return (
            f"eq=contrast={con}:saturation={sat}:brightness={round(-0.03 * i, 3)},"
            f"colorbalance=rs={round(0.06 * i, 3)}:bs={round(-0.05 * i, 3)},"
            f"vignette=angle={vig}"
        )

    if effect_id == "retro_vhs":
        shift = max(1, int(round(4 * i)))
        sat = round(1.0 - 0.18 * i, 3)
        return (
            f"format=rgba,rgbashift=rh={shift}:bh={-shift},format=yuv420p,"
            f"eq=saturation={sat}:contrast={round(1.0 + 0.1 * i, 3)},"
            f"vignette=angle={round(0.35 + 0.35 * i, 3)}"
        )

    if effect_id == "camcorder_hud":
        sat = round(1.0 - 0.22 * i, 3)
        return (
            f"eq=saturation={sat}:contrast={round(1.0 + 0.06 * i, 3)}:brightness={round(-0.04 * i, 3)},"
            f"vignette=angle={round(0.3 + 0.35 * i, 3)}"
        )

    if effect_id == "warm_nostalgia":
        return (
            f"colorbalance=rs={round(0.11 * i, 3)}:gs={round(0.04 * i, 3)}:bs={round(-0.10 * i, 3)},"
            f"eq=brightness={round(-0.02 * i, 3)}:saturation={round(1.0 - 0.12 * i, 3)},"
            f"vignette=angle={round(0.25 + 0.4 * i, 3)}"
        )

    if effect_id == "rainy_vignette":
        return (
            f"colorbalance=rs={round(-0.08 * i, 3)}:gs={round(0.02 * i, 3)}:bs={round(0.12 * i, 3)},"
            f"eq=brightness={round(-0.06 * i, 3)}:saturation={round(1.0 - 0.28 * i, 3)}:contrast={round(1.0 + 0.1 * i, 3)},"
            f"vignette=angle={round(0.45 + 0.45 * i, 3)}"
        )

    if effect_id == "lofi_grain":
        return (
            f"eq=saturation={round(1.0 - 0.15 * i, 3)}:brightness={round(-0.02 * i, 3)},"
            f"vignette=angle={round(0.2 + 0.25 * i, 3)}"
        )

    if effect_id == "soft_blur":
        sigma = round(2.0 + 18.0 * i, 1)
        return (
            f"gblur=sigma={sigma},"
            f"eq=brightness={round(-0.05 * i, 3)}:saturation={round(1.0 - 0.1 * i, 3)},"
            f"vignette=angle={round(0.25 + 0.35 * i, 3)}"
        )

    if effect_id == "black_white":
        con = round(1.0 + 0.24 * i, 3)
        sat = round(max(0.0, 1.0 - 1.0 * i), 3)
        return (
            f"eq=saturation={sat}:contrast={con}:brightness={round(-0.03 * i, 3)},"
            f"vignette=angle={round(0.3 + 0.45 * i, 3)}"
        )

    if effect_id == "sepia_old":
        return (
            f"colorbalance=rs={round(0.22 * i, 3)}:gs={round(0.08 * i, 3)}:bs={round(-0.18 * i, 3)},"
            f"eq=saturation={round(1.0 - 0.45 * i, 3)}:contrast={round(1.0 + 0.05 * i, 3)},"
            f"vignette=angle={round(0.3 + 0.45 * i, 3)}"
        )

    if effect_id == "cyber_night":
        return (
            f"colorbalance=rs={round(0.10 * i, 3)}:gs={round(-0.06 * i, 3)}:bs={round(0.18 * i, 3)},"
            f"eq=saturation={round(1.0 + 0.18 * i, 3)}:contrast={round(1.0 + 0.12 * i, 3)}:brightness={round(-0.05 * i, 3)},"
            f"vignette=angle={round(0.35 + 0.4 * i, 3)}"
        )

    if effect_id == "golden_hour":
        return (
            f"colorbalance=rm={round(0.16 * i, 3)}:gm={round(0.06 * i, 3)}:bm={round(-0.14 * i, 3)},"
            f"eq=saturation={round(1.0 + 0.12 * i, 3)}:brightness={round(0.02 * i, 3)},"
            f"vignette=angle={round(0.2 + 0.3 * i, 3)}"
        )

    if effect_id == "faded_matte":
        return (
            f"eq=contrast={round(1.0 - 0.18 * i, 3)}:saturation={round(1.0 - 0.22 * i, 3)}:brightness={round(0.04 * i, 3)},"
            f"colorbalance=rs={round(0.05 * i, 3)}:bs={round(0.04 * i, 3)}"
        )

    if effect_id == "dark_mood_quote":
        mult = round(max(0.18, 1.0 - 0.62 * i), 3)
        sat = round(max(0.2, 1.0 - 0.35 * i), 3)
        con = round(1.0 + 0.14 * i, 3)
        vig = round(0.45 + 0.55 * i, 3)
        return (
            f"lutrgb=r='val*{mult}':g='val*{mult}':b='val*{mult}',"
            f"eq=saturation={sat}:contrast={con},"
            f"colorbalance=rs={round(0.04 * i, 3)}:bs={round(-0.02 * i, 3)},"
            f"vignette=angle={vig}"
        )

    custom = get_custom_color(effect_id)
    if custom:
        p = custom.get("params") or {}
        parts: List[str] = []
        blur_v = float(p.get("blur", 0.0)) * i
        if blur_v > 0.1:
            parts.append(f"gblur=sigma={round(blur_v, 1)}")
        dim_v = float(p.get("dim", 0.0)) * i
        if dim_v > 0.01:
            mult = round(max(0.08, 1.0 - 0.90 * min(0.95, dim_v)), 3)
            parts.append(f"lutrgb=r='val*{mult}':g='val*{mult}':b='val*{mult}'")
        br = round(float(p.get("brightness", 0.0)) * i, 3)
        con = round(1.0 + (float(p.get("contrast", 1.0)) - 1.0) * i, 3)
        sat = round(1.0 + (float(p.get("saturation", 1.0)) - 1.0) * i, 3)
        parts.append(f"eq=brightness={br}:contrast={con}:saturation={sat}")
        warm = round(float(p.get("warmth", 0.0)) * i, 3)
        if abs(warm) > 0.005:
            parts.append(f"colorbalance=rs={warm}:bs={round(-warm, 3)}")
        vig = round(float(p.get("vignette", 0.0)) * i, 3)
        if vig > 0.02:
            parts.append(f"vignette=angle={round(0.15 + 0.85 * vig, 3)}")
        return ",".join(parts)

    return ""


def build_grain_filter(effect_id: str, intensity: float) -> str:
    """Lightweight temporal film grain filter (YUV-native)."""
    i = max(0.0, min(1.0, float(intensity)))
    if i <= 0.01:
        return ""
    grain_map = {
        "vintage_film": max(4, int(round(16 * i))),
        "retro_vhs": max(5, int(round(20 * i))),
        "camcorder_hud": max(4, int(round(14 * i))),
        "lofi_grain": max(3, int(round(13 * i))),
    }
    strength = grain_map.get(effect_id, 0)
    if strength <= 0:
        custom = get_custom_color(effect_id)
        if custom:
            g = int((custom.get("params") or {}).get("grain", 0))
            if g > 0:
                strength = max(2, int(round(g * i)))
    if strength <= 0:
        return ""
    return f"noise=alls={strength}:allf=t"


def _escape_ffmpeg_path(p: Path) -> str:
    return str(p).replace("\\", "/").replace(":", "\\:")


def build_camcorder_timer_filter(width: int, height: int, intensity: float, font_file_arg: str = "hud.ttf") -> str:
    """
    Adds a real ticking HH:MM:SS camcorder timecode counter at bottom-left
    and a blinking red REC indicator dot in the final FFmpeg pass.
    Uses a clean relative font filename inside work_dir to avoid Windows
    Unicode/space/colon escaping bugs in FFmpeg drawtext/fontconfig.
    """
    i = max(0.15, min(1.0, float(intensity)))
    alpha = round(min(0.92, 0.85 * i), 2)
    pad = int(min(width, height) * 0.055)
    arm = int(min(width, height) * 0.045)
    stroke = max(2, int(min(width, height) * 0.0025))
    font_size = max(16, int(min(width, height) * 0.025))
    dot_r = max(5, int(min(width, height) * 0.008))

    timer_x = pad + arm + dot_r
    timer_y = height - pad - int(font_size * 1.05)

    # Blinking red dot next to REC (matches overlay_renderer.py anchor)
    dot_x = pad + arm + dot_r * 2
    dot_y = pad + dot_r + stroke
    dot_size = dot_r * 2

    tc_expr = (
        "%{eif\\:trunc(t/3600)\\:d\\:2}\\:"
        "%{eif\\:mod(trunc(t/60),60)\\:d\\:2}\\:"
        "%{eif\\:mod(trunc(t),60)\\:d\\:2}"
    )
    draw_timer = (
        f"drawtext=fontfile={font_file_arg}:text='{tc_expr}':"
        f"x={timer_x}:y={timer_y}:fontsize={font_size}:"
        f"fontcolor=0xF2F0E8@{alpha}:shadowcolor=black@0.55:shadowx=2:shadowy=2"
    )
    blink_dot = (
        f"drawbox=x={dot_x - dot_r}:y={dot_y - dot_r}:"
        f"w={dot_size}:h={dot_size}:color=0xE24C41@{alpha}:t=fill:"
        f"enable='lt(mod(t,1.2),0.68)'"
    )
    return f"{draw_timer},{blink_dot}"


@dataclass
class RenderJobState:
    job_id: str
    status: str = "queued"
    stage: str = "queued"
    percent: float = 0.0
    message: str = "Đang khởi tạo..."
    eta_seconds: Optional[float] = None
    output_video_name: Optional[str] = None
    timestamps_text: str = ""
    total_duration: float = 0.0
    error: Optional[str] = None
    cancel_requested: bool = False
    process: Optional[subprocess.Popen] = field(default=None, repr=False)

    def to_dict(self) -> Dict:
        return {
            "jobId": self.job_id,
            "status": self.status,
            "stage": self.stage,
            "percent": round(self.percent, 1),
            "message": self.message,
            "etaSeconds": round(self.eta_seconds, 1) if self.eta_seconds is not None else None,
            "outputVideoUrl": f"/api/outputs/{self.output_video_name}" if self.output_video_name else None,
            "outputFileName": self.output_video_name,
            "timestampsText": self.timestamps_text,
            "totalDuration": round(self.total_duration, 2),
            "error": self.error,
        }


def _write_slides_concat_file(segments: List[SlideSegment], dest: Path) -> None:
    lines: List[str] = []
    for seg in segments:
        escaped = str(seg.image_path).replace("\\", "/").replace("'", "'\\''")
        lines.append(f"file '{escaped}'")
        lines.append(f"duration {seg.duration:.4f}")
    if segments:
        last_escaped = str(segments[-1].image_path).replace("\\", "/").replace("'", "'\\''")
        lines.append(f"file '{last_escaped}'")
    dest.write_text("\n".join(lines), encoding="utf-8")


def _pregrade_static_image(
    bg_path: Path,
    width: int,
    height: int,
    effect_id: str,
    effect_intensity: float,
    work_dir: Path,
    bg_blur: float = 0.0,
    bg_dim: float = 0.0,
) -> Path:
    """Scales, crops, blurs/dims, and applies static color/vignette grading ONCE to a single PNG."""
    out_png = work_dir / "graded_bg.png"
    vf_parts = [
        f"scale={width}:{height}:force_original_aspect_ratio=increase",
        f"crop={width}:{height}",
        "setsar=1",
    ]
    if bg_blur > 0.1:
        vf_parts.append(f"gblur=sigma={round(float(bg_blur), 1)}")
    if bg_dim > 0.01:
        mult = round(max(0.05, 1.0 - 0.92 * min(0.95, float(bg_dim))), 3)
        vf_parts.append(f"lutrgb=r='val*{mult}':g='val*{mult}':b='val*{mult}'")
    static_fx = build_static_effect_filter(effect_id, effect_intensity)
    if static_fx:
        vf_parts.append(static_fx)

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(bg_path),
        "-vf",
        ",".join(vf_parts),
        "-frames:v",
        "1",
        str(out_png),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not out_png.exists():
        raise RuntimeError(f"Lỗi xử lý ảnh nền: {proc.stderr[-300:]}")
    return out_png


def _pregrade_loop_clip(
    bg_path: Path,
    width: int,
    height: int,
    effect_id: str,
    effect_intensity: float,
    work_dir: Path,
    vcodec_args: List[str],
    bg_blur: float = 0.0,
    bg_dim: float = 0.0,
    target_fps: int = 30,
) -> Path:
    """
    Scales, crops, blurs/dims, and bakes ALL visual effects into the short background clip ONCE,
    so looping across a 4-60 minute video does zero per-frame filtering.
    """
    out_clip = work_dir / "graded_loop.mp4"
    vf_parts = [
        f"fps={target_fps}",
        f"scale={width}:{height}:force_original_aspect_ratio=increase",
        f"crop={width}:{height}",
        "setsar=1",
    ]
    if bg_blur > 0.1:
        vf_parts.append(f"gblur=sigma={round(float(bg_blur), 1)}")
    if bg_dim > 0.01:
        mult = round(max(0.05, 1.0 - 0.92 * min(0.95, float(bg_dim))), 3)
        vf_parts.append(f"lutrgb=r='val*{mult}':g='val*{mult}':b='val*{mult}'")
    static_fx = build_static_effect_filter(effect_id, effect_intensity)
    if static_fx:
        vf_parts.append(static_fx)
    grain_fx = build_grain_filter(effect_id, effect_intensity)
    if grain_fx:
        vf_parts.append(grain_fx)
    vf_parts.append("format=yuv420p")

    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(bg_path),
        "-an",
        "-vf",
        ",".join(vf_parts),
        *vcodec_args,
        "-pix_fmt",
        "yuv420p",
        str(out_clip),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0 or not out_clip.exists():
        raise RuntimeError(f"Lỗi xử lý clip nền: {proc.stderr[-400:]}")
    return out_clip


def run_render_job(job: RenderJobState, payload: Dict) -> None:
    work_dir = JOBS_DIR / job.job_id
    work_dir.mkdir(parents=True, exist_ok=True)

    try:
        job.status = "running"
        job.stage = "audio"
        job.percent = 2.0
        job.message = "Đang kiểm tra đầu vào..."

        bg_path = Path(payload["backgroundPath"])
        if not bg_path.exists():
            raise FileNotFoundError("Không tìm thấy file ảnh/video nền.")

        bg_type = payload.get("backgroundType", "image")
        format_preset = payload.get("format", "youtube_16_9")
        resolution = payload.get("resolution", "1080p")
        width, height = get_dimensions(format_preset, resolution)
        effect_id = payload.get("effect", "none")
        effect_intensity = float(payload.get("effectIntensity", 0.5))
        motion_effect = str(payload.get("motionEffect", "none") or "none")
        motion_intensity = float(payload.get("motionIntensity", 0.6))
        has_motion = motion_effect != "none" and motion_intensity > 0.01
        bg_blur = float(payload.get("backgroundBlur", 0.0))
        bg_dim = float(payload.get("backgroundDim", 0.0))
        audio_effect = payload.get("audioEffect", "none")
        crossfade = float(payload.get("crossfadeSeconds", 0.0))
        normalize_audio = bool(payload.get("normalizeAudio", True))
        quality = str(payload.get("quality", "high"))
        raw_fps = int(payload.get("fps", 30))
        target_fps = raw_fps if raw_fps in (24, 30, 60) else 30
        codec, encoder_tag, base_vcodec_args, default_abitrate = get_encoder_args(quality)
        req_abitrate = str(payload.get("audioBitrate") or default_abitrate)
        audio_bitrate = req_abitrate if req_abitrate in ("192k", "256k", "320k") else default_abitrate
        tracks = payload.get("tracks", [])

        # Stage 1: Prepare & merge audio (2% -> 26%)
        def on_audio_progress(p: float, msg: str) -> None:
            job.percent = 2.0 + p * 24.0
            job.message = msg

        master_audio, prepared_tracks, total_dur, timestamps_text = prepare_and_merge_audio(
            tracks=tracks,
            work_dir=work_dir,
            crossfade_seconds=crossfade,
            normalize_audio=normalize_audio,
            audio_effect=audio_effect,
            audio_bitrate=audio_bitrate,
            on_progress=on_audio_progress,
            cancel_check=lambda: job.cancel_requested,
        )
        job.total_duration = total_dur
        job.timestamps_text = timestamps_text

        # Stage 2: Pre-grade background ONCE & render slides (26% -> 42%)
        job.stage = "slides"
        job.percent = 27.0

        graded_bg_image: Optional[Path] = None
        graded_loop_clip: Optional[Path] = None
        particle_alpha_clip: Optional[Path] = None
        grain_fx = build_grain_filter(effect_id, effect_intensity)

        def on_motion_progress(p: float, msg: str) -> None:
            job.percent = 28.0 + p * 8.0
            job.message = msg

        if bg_type == "image":
            job.message = "Đang xử lý ảnh nền và bộ lọc màu..."
            graded_bg_image = _pregrade_static_image(
                bg_path, width, height, effect_id, effect_intensity, work_dir, bg_blur, bg_dim
            )
            if has_motion:
                job.message = f"Đang tạo vòng lặp hiệu ứng động ({target_fps}fps)..."
                graded_loop_clip = render_particle_bg_loop(
                    base_image_path=graded_bg_image,
                    effect_id=motion_effect,
                    intensity=motion_intensity,
                    width=width,
                    height=height,
                    fps=target_fps,
                    work_dir=work_dir,
                    vcodec_args=base_vcodec_args,
                    grain_fx=grain_fx,
                    on_progress=on_motion_progress,
                    cancel_check=lambda: job.cancel_requested,
                )
        else:
            job.message = f"Đang xử lý clip lặp 1 lần ({encoder_tag}, {target_fps}fps)..."
            graded_loop_clip = _pregrade_loop_clip(
                bg_path,
                width,
                height,
                effect_id,
                effect_intensity,
                work_dir,
                base_vcodec_args,
                bg_blur,
                bg_dim,
                target_fps=target_fps,
            )
            if has_motion:
                job.message = f"Đang tạo lớp hiệu ứng động trong suốt ({target_fps}fps)..."
                particle_alpha_clip = render_particle_alpha_loop(
                    effect_id=motion_effect,
                    intensity=motion_intensity,
                    width=width,
                    height=height,
                    fps=target_fps,
                    work_dir=work_dir,
                    on_progress=on_motion_progress,
                    cancel_check=lambda: job.cancel_requested,
                )

        def on_slide_progress(p: float, msg: str) -> None:
            job.percent = 36.0 + p * 6.0
            job.message = msg

        segments = render_overlay_slides(
            tracks=prepared_tracks,
            width=width,
            height=height,
            config=payload,
            work_dir=work_dir,
            on_progress=on_slide_progress,
            cancel_check=lambda: job.cancel_requested,
            base_image_path=graded_bg_image if (bg_type == "image" and not has_motion) else None,
        )
        slides_txt = work_dir / "slides.txt"
        _write_slides_concat_file(segments, slides_txt)

        if job.cancel_requested:
            raise InterruptedError("Đã hủy tiến trình.")

        # Stage 3: Encode final MP4 with FFmpeg (42% -> 98%)
        job.stage = "encoding"
        job.percent = 43.0

        safe_name = "".join(
            ch if ch.isalnum() or ch in ("-", "_") else "_"
            for ch in (payload.get("outputName") or f"chill_1_truc_{job.job_id[:8]}")
        ).strip("_") or f"chill_1_truc_{job.job_id[:8]}"
        output_filename = f"{safe_name}_{job.job_id[:6]}.mp4"
        output_path = OUTPUTS_DIR / output_filename

        ts_path = OUTPUTS_DIR / f"{safe_name}_{job.job_id[:6]}_timestamps.txt"
        ts_path.write_text(timestamps_text, encoding="utf-8")

        vcodec_args = list(base_vcodec_args)
        cam_timer_fx = ""
        if effect_id == "camcorder_hud":
            hud_font_dest = work_dir / "hud.ttf"
            shutil.copy2(get_font_path("be_vietnam"), hud_font_dest)
            cam_timer_fx = build_camcorder_timer_filter(width, height, effect_intensity, "hud.ttf")

        video_fade_req = float(payload.get("videoFadeSeconds", 0.0))
        fade_sec = max(0.0, min(video_fade_req, total_dur * 0.4)) if total_dur > 1.0 else 0.0
        v_fade_fx = ""
        acodec_args = ["-c:a", "copy"]
        if fade_sec > 0.05:
            fade_out_st = max(0.0, total_dur - fade_sec)
            v_fade_fx = f"fade=t=in:st=0:d={fade_sec:.3f},fade=t=out:st={fade_out_st:.3f}:d={fade_sec:.3f}"
            acodec_args = [
                "-af",
                f"afade=t=in:st=0:d={fade_sec:.3f},afade=t=out:st={fade_out_st:.3f}:d={fade_sec:.3f}",
                "-c:a",
                "aac",
                "-b:a",
                audio_bitrate,
            ]

        if bg_type == "image" and not has_motion:
            # FAST PATH: Background + static color/vignette + text already baked into slide JPGs!
            if grain_fx or cam_timer_fx or v_fade_fx:
                fps = target_fps if (v_fade_fx or quality in ("high", "ultra")) else min(target_fps, 24)
                vf_chain = [f"fps={fps}"]
                if grain_fx:
                    vf_chain.append(grain_fx)
                if cam_timer_fx:
                    vf_chain.append(cam_timer_fx)
                if v_fade_fx:
                    vf_chain.append(v_fade_fx)
                vf_chain.append("format=yuv420p")
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(slides_txt),
                    "-i",
                    str(master_audio),
                    "-vf",
                    ",".join(vf_chain),
                    *vcodec_args,
                    "-pix_fmt",
                    "yuv420p",
                    *acodec_args,
                    "-t",
                    f"{total_dur:.3f}",
                    "-movflags",
                    "+faststart",
                    "-progress",
                    "pipe:1",
                    "-nostats",
                    str(output_path),
                ]
            else:
                fps = 2
                if codec == "libx264":
                    vcodec_args.extend(["-tune", "stillimage"])
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(slides_txt),
                    "-i",
                    str(master_audio),
                    "-r",
                    str(fps),
                    *vcodec_args,
                    "-pix_fmt",
                    "yuv420p",
                    *acodec_args,
                    "-t",
                    f"{total_dur:.3f}",
                    "-movflags",
                    "+faststart",
                    "-progress",
                    "pipe:1",
                    "-nostats",
                    str(output_path),
                ]
        else:
            # FAST LOOP CLIP PATH: Pre-graded clip (or image+particles loop) + optional alpha particles + lightweight YUV overlay
            fps = target_fps
            assert graded_loop_clip is not None
            post_filters = []
            if cam_timer_fx:
                post_filters.append(cam_timer_fx)
            if v_fade_fx:
                post_filters.append(v_fade_fx)
            post_chain = ("," + ",".join(post_filters)) if post_filters else ""

            if particle_alpha_clip is not None:
                filter_complex = (
                    f"[1:v]scale={width}:{height}:flags=bilinear[part];"
                    f"[0:v][part]overlay=0:0:shortest=0[bgp];"
                    f"[bgp][2:v]overlay=0:0:format=yuv420:shortest=0{post_chain}[vout]"
                )
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-stream_loop",
                    "-1",
                    "-i",
                    str(graded_loop_clip),
                    "-stream_loop",
                    "-1",
                    "-i",
                    str(particle_alpha_clip),
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(slides_txt),
                    "-i",
                    str(master_audio),
                    "-filter_complex",
                    filter_complex,
                    "-map",
                    "[vout]",
                    "-map",
                    "3:a",
                    *vcodec_args,
                    "-pix_fmt",
                    "yuv420p",
                    *acodec_args,
                    "-t",
                    f"{total_dur:.3f}",
                    "-movflags",
                    "+faststart",
                    "-progress",
                    "pipe:1",
                    "-nostats",
                    str(output_path),
                ]
            else:
                filter_complex = (
                    f"[0:v][1:v]overlay=0:0:format=yuv420:shortest=0{post_chain}[vout]"
                )
                cmd = [
                    "ffmpeg",
                    "-y",
                    "-stream_loop",
                    "-1",
                    "-i",
                    str(graded_loop_clip),
                    "-f",
                    "concat",
                    "-safe",
                    "0",
                    "-i",
                    str(slides_txt),
                    "-i",
                    str(master_audio),
                    "-filter_complex",
                    filter_complex,
                    "-map",
                    "[vout]",
                    "-map",
                    "2:a",
                    *vcodec_args,
                    "-pix_fmt",
                    "yuv420p",
                    *acodec_args,
                    "-t",
                    f"{total_dur:.3f}",
                    "-movflags",
                    "+faststart",
                    "-progress",
                    "pipe:1",
                    "-nostats",
                    str(output_path),
                ]

        job.message = f"Đang encode video ({width}x{height} @ {fps}fps, {encoder_tag})..."

        start_wall = time.monotonic()
        total_us = max(1.0, total_dur * 1_000_000.0)
        stderr_tail: List[str] = []

        proc = subprocess.Popen(
            cmd,
            cwd=str(work_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )
        job.process = proc

        def _drain_stderr(pipe) -> None:
            for err_line in pipe:
                stderr_tail.append(err_line.rstrip())
                if len(stderr_tail) > 30:
                    stderr_tail.pop(0)

        err_thread = threading.Thread(target=_drain_stderr, args=(proc.stderr,), daemon=True)
        err_thread.start()

        assert proc.stdout is not None
        for line in proc.stdout:
            if job.cancel_requested:
                proc.terminate()
                raise InterruptedError("Đã hủy tiến trình.")

            line = line.strip()
            if line.startswith("out_time_us="):
                val = line.split("=", 1)[1].strip()
                if val.isdigit():
                    out_us = int(val)
                    ratio = max(0.0, min(1.0, out_us / total_us))
                    job.percent = 43.0 + ratio * 55.0
                    elapsed = time.monotonic() - start_wall
                    if ratio > 0.02:
                        job.eta_seconds = max(0.0, elapsed * (1.0 - ratio) / ratio)
                    job.message = (
                        f"Đang render video ({int(round(ratio * 100))}%, {encoder_tag})..."
                    )

        proc.wait()
        err_thread.join(timeout=2.0)

        if job.cancel_requested:
            raise InterruptedError("Đã hủy tiến trình.")

        if proc.returncode != 0:
            raise RuntimeError(
                "FFmpeg lỗi khi xuất video: " + " | ".join(stderr_tail[-4:])
            )

        job.stage = "completed"
        job.status = "completed"
        job.percent = 100.0
        job.eta_seconds = 0.0
        job.output_video_name = output_filename
        job.message = f"Hoàn tất trong {int(round(time.monotonic() - start_wall))}s ({encoder_tag})!"
        try:
            record_rendered_tracks(
                track_titles=[t.title for t in prepared_tracks],
                output_filename=output_filename,
                format_preset=format_preset,
                resolution=resolution,
            )
        except Exception:
            pass

    except InterruptedError:
        job.status = "cancelled"
        job.stage = "cancelled"
        job.message = "Đã hủy render và dọn tệp tạm."
        if job.process and job.process.poll() is None:
            job.process.terminate()
    except Exception as exc:
        job.status = "failed"
        job.stage = "failed"
        job.error = str(exc)
        job.message = f"Lỗi: {exc}"
    finally:
        job.process = None
        shutil.rmtree(work_dir, ignore_errors=True)
