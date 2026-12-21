from __future__ import annotations

import re
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, List, Optional


_JUNK_PATTERNS = [
    r"\s*[\(\[\{]\s*(official\s*(mv|music\s*video|video|audio|visualizer|lyric\s*video)|lyrics?\s*video|lyrics?|audio|mv|hd|4k|hq|prod\.?[^)\]\}]*|ft\.?[^)\]\}]*|feat\.?[^)\]\}]*)\s*[\)\]\}]",
    r"\s*\|\s*(official.*|lyrics?.*|mv.*)$",
    r"\s*-\s*official\s*(mv|audio|video).*$",
]


def clean_song_title(filename_or_title: str) -> str:
    name = Path(filename_or_title).stem if "." in filename_or_title else filename_or_title
    name = name.replace("_", " ").strip()
    # Strip leading track numbering like "01. " or "1 - "
    name = re.sub(r"^\d{1,2}\s*[\.\-\)]\s*", "", name)
    for pat in _JUNK_PATTERNS:
        name = re.sub(pat, "", name, flags=re.IGNORECASE)
    name = re.sub(r"\s{2,}", " ", name).strip(" -|")
    return name or filename_or_title


def probe_duration(media_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(media_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"ffprobe failed for {media_path.name}: {proc.stderr.strip()}")
    raw = proc.stdout.strip()
    try:
        dur = float(raw)
    except ValueError as exc:
        raise RuntimeError(f"Invalid duration '{raw}' for {media_path.name}") from exc
    if dur <= 0:
        raise RuntimeError(f"Non-positive duration ({dur}) for {media_path.name}")
    return dur


def format_timestamp(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    hrs, rem = divmod(total, 3600)
    mins, secs = divmod(rem, 60)
    if hrs > 0:
        return f"{hrs:02d}:{mins:02d}:{secs:02d}"
    return f"{mins:02d}:{secs:02d}"


@dataclass
class PreparedTrack:
    index: int
    title: str
    source_path: Path
    normalized_path: Path
    duration: float
    start_time: float
    slide_duration: float
    lyrics: str = ""


def prepare_and_merge_audio(
    tracks: List[dict],
    work_dir: Path,
    crossfade_seconds: float = 0.0,
    normalize_audio: bool = True,
    audio_effect: str = "none",
    audio_bitrate: str = "320k",
    on_progress: Optional[Callable[[float, str], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> tuple[Path, List[PreparedTrack], float, str]:
    """
    Normalizes all audio tracks to 44100Hz stereo WAV, measures exact duration on
    normalized files (eliminating VBR MP3 drift), merges them into master_audio.m4a,
    and returns (master_audio_path, prepared_tracks, total_duration, timestamps_text).
    """
    if not tracks:
        raise ValueError("Danh sách nhạc đang trống.")

    norm_dir = work_dir / "audio_norm"
    norm_dir.mkdir(parents=True, exist_ok=True)

    prepared: List[PreparedTrack] = []
    total_tracks = len(tracks)

    for idx, t in enumerate(tracks):
        if cancel_check and cancel_check():
            raise InterruptedError("Đã hủy tiến trình.")

        src = Path(t["filePath"])
        if not src.exists():
            raise FileNotFoundError(f"Không tìm thấy file nhạc: {src.name}")

        out_wav = norm_dir / f"track_{idx + 1:03d}.wav"
        af_parts = ["aresample=44100", "aformat=channel_layouts=stereo"]

        if audio_effect == "lofi_muffled":
            af_parts.append("lowpass=f=2400")
            af_parts.append("bass=g=3:f=110")
        elif audio_effect == "chill_reverb":
            af_parts.append("aecho=0.8:0.75:60|120:0.22|0.14")
        elif audio_effect == "slowed_chill":
            af_parts.append("atempo=0.90")
            af_parts.append("aecho=0.8:0.78:70|140:0.26|0.16")
        elif audio_effect == "fade_edges":
            try:
                raw_d = probe_duration(src)
                if raw_d > 5.0:
                    af_parts.append("afade=t=in:st=0:d=2")
                    af_parts.append(f"afade=t=out:st={max(0.1, raw_d - 2.0):.3f}:d=2")
            except Exception:
                pass

        if normalize_audio:
            af_parts.append("loudnorm=I=-14:TP=-1.5:LRA=11")

        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(src),
            "-vn",
            "-af",
            ",".join(af_parts),
            "-c:a",
            "pcm_s16le",
            str(out_wav),
        ]
        if on_progress:
            on_progress(
                (idx / max(total_tracks, 1)) * 0.65,
                f"Chuẩn hóa âm thanh ({idx + 1}/{total_tracks}): {t['title']}",
            )

        proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
        if proc.returncode != 0:
            raise RuntimeError(
                f"Lỗi chuẩn hóa audio '{t['title']}': {proc.stderr[-400:]}"
            )

        exact_dur = probe_duration(out_wav)
        prepared.append(
            PreparedTrack(
                index=idx + 1,
                title=t["title"].strip() or clean_song_title(src.name),
                source_path=src,
                normalized_path=out_wav,
                duration=exact_dur,
                start_time=0.0,
                slide_duration=exact_dur,
                lyrics=t.get("lyrics", "") or "",
            )
        )

    if cancel_check and cancel_check():
        raise InterruptedError("Đã hủy tiến trình.")

    # Clamp crossfade so it never exceeds half of the shortest track
    min_dur = min(p.duration for p in prepared)
    fade = max(0.0, min(float(crossfade_seconds), max(0.0, min_dur * 0.4)))
    if len(prepared) == 1:
        fade = 0.0

    # Calculate exact start_time and slide_duration
    cursor = 0.0
    for i, p in enumerate(prepared):
        p.start_time = cursor
        if fade > 0 and i < len(prepared) - 1:
            p.slide_duration = max(0.2, p.duration - fade)
            cursor += p.duration - fade
        else:
            p.slide_duration = p.duration
            cursor += p.duration

    master_audio = work_dir / "master_audio.m4a"
    if on_progress:
        on_progress(0.75, "Đang ghép master audio...")

    safe_bitrate = audio_bitrate if audio_bitrate in ("192k", "256k", "320k") else "320k"

    if len(prepared) == 1:
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            str(prepared[0].normalized_path),
            "-c:a",
            "aac",
            "-b:a",
            safe_bitrate,
            "-movflags",
            "+faststart",
            str(master_audio),
        ]
    elif fade <= 0.01:
        concat_file = work_dir / "audio_concat.txt"
        lines = []
        for p in prepared:
            escaped = str(p.normalized_path).replace("\\", "/").replace("'", "'\\''")
            lines.append(f"file '{escaped}'")
        concat_file.write_text("\n".join(lines), encoding="utf-8")
        cmd = [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_file),
            "-c:a",
            "aac",
            "-b:a",
            safe_bitrate,
            "-movflags",
            "+faststart",
            str(master_audio),
        ]
    else:
        cmd = ["ffmpeg", "-y"]
        for p in prepared:
            cmd.extend(["-i", str(p.normalized_path)])

        filter_parts = []
        prev_label = "[0:a]"
        for i in range(1, len(prepared)):
            out_label = "[aout]" if i == len(prepared) - 1 else f"[a{i}]"
            filter_parts.append(
                f"{prev_label}[{i}:a]acrossfade=d={fade:.3f}:c1=tri:c2=tri{out_label}"
            )
            prev_label = out_label

        cmd.extend(
            [
                "-filter_complex",
                ";".join(filter_parts),
                "-map",
                "[aout]",
                "-c:a",
                "aac",
                "-b:a",
                safe_bitrate,
                "-movflags",
                "+faststart",
                str(master_audio),
            ]
        )

    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"Lỗi ghép master audio: {proc.stderr[-500:]}")

    total_duration = probe_duration(master_audio)
    # Adjust final slide duration slightly to match exact encoded audio length
    if prepared:
        sum_before_last = sum(p.slide_duration for p in prepared[:-1])
        prepared[-1].slide_duration = max(0.5, total_duration - sum_before_last)

    ts_lines = [
        f"{format_timestamp(p.start_time)} {p.index}. {p.title}" for p in prepared
    ]
    timestamps_text = "\n".join(ts_lines)

    if on_progress:
        on_progress(1.0, "Hoàn tất xử lý âm thanh.")

    return master_audio, prepared, total_duration, timestamps_text
