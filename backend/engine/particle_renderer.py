from __future__ import annotations

import math
import random
import subprocess
from pathlib import Path
from typing import Callable, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter

from .custom_effects import get_custom_motion


LOOP_SECONDS = 6.0


def _make_soft_disc(diameter: int, color: Tuple[int, int, int], alpha: int, blur: float) -> Image.Image:
    pad = max(2, int(math.ceil(blur * 2.5)))
    size = diameter + pad * 2
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    draw.ellipse((pad, pad, pad + diameter, pad + diameter), fill=(*color, alpha))
    if blur > 0.2:
        img = img.filter(ImageFilter.GaussianBlur(radius=blur))
    return img


def _make_rain_streak(length: int, thickness: int, color: Tuple[int, int, int], alpha: int) -> Image.Image:
    w = max(8, int(length * 0.35) + thickness * 4)
    h = max(12, length + thickness * 4)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    x0 = w - thickness * 2
    y0 = thickness * 2
    x1 = thickness * 2
    y1 = h - thickness * 2
    draw.line((x0, y0, x1, y1), fill=(*color, alpha), width=max(1, thickness))
    return img.filter(ImageFilter.GaussianBlur(radius=0.6))


def _make_petal_sprite(
    w: int,
    h: int,
    color: Tuple[int, int, int],
    alpha: int,
    angle_deg: float,
    kind: str = "petal",
) -> Image.Image:
    base_s = max(w, h) * 2 + 8
    img = Image.new("RGBA", (base_s, base_s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    cx = base_s // 2
    cy = base_s // 2

    if kind == "heart":
        r = max(4, w // 2)
        pts = []
        for i in range(28):
            t = (i / 28.0) * math.tau
            hx = 16 * (math.sin(t) ** 3)
            hy = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
            pts.append((cx + hx * r / 17.0, cy + hy * r / 17.0))
        draw.polygon(pts, fill=(*color, alpha))
        img = img.filter(ImageFilter.GaussianBlur(radius=0.9))
    elif kind == "star":
        r_out = max(4, w // 2)
        r_in = max(1, int(r_out * 0.25))
        pts = []
        for i in range(8):
            ang = i * (math.pi / 4.0)
            rad = r_out if i % 2 == 0 else r_in
            pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
        draw.polygon(pts, fill=(*color, alpha))
        img = img.filter(ImageFilter.GaussianBlur(radius=0.7))
    elif kind == "leaf":
        rx = max(3, w // 2)
        ry = max(5, h // 2)
        pts = [
            (cx, cy - ry),
            (cx + rx, cy - ry * 0.2),
            (cx + rx * 0.7, cy + ry * 0.6),
            (cx, cy + ry),
            (cx - rx * 0.7, cy + ry * 0.6),
            (cx - rx, cy - ry * 0.2),
        ]
        draw.polygon(pts, fill=(*color, alpha))
    else:
        # Soft teardrop petal
        rx = max(3, w // 2)
        ry = max(5, h // 2)
        draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(*color, alpha))
        img = img.filter(ImageFilter.GaussianBlur(radius=0.5))

    if abs(angle_deg) > 0.5:
        img = img.rotate(angle_deg, resample=Image.BICUBIC, expand=True)
    bbox = img.getbbox()
    return img.crop(bbox) if bbox else img


def _make_shooting_star(length: int, color: Tuple[int, int, int], alpha: int) -> Image.Image:
    w = length + 16
    h = int(length * 0.45) + 16
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    steps = 12
    x_start, y_start = 8, 8
    x_end, y_end = w - 8, h - 8
    for s in range(steps):
        f0 = s / steps
        f1 = (s + 1) / steps
        ax = x_start + (x_end - x_start) * f0
        ay = y_start + (y_end - y_start) * f0
        bx = x_start + (x_end - x_start) * f1
        by = y_start + (y_end - y_start) * f1
        seg_a = int(alpha * (f1 ** 1.8))
        seg_w = max(1, int(1 + 2.5 * f1))
        draw.line((ax, ay, bx, by), fill=(*color, seg_a), width=seg_w)
    draw.ellipse((x_end - 3, y_end - 3, x_end + 3, y_end + 3), fill=(255, 255, 255, min(255, alpha + 30)))
    return img.filter(ImageFilter.GaussianBlur(radius=0.8))


def _build_particles(effect_id: str, w: int, h: int, intensity: float) -> Tuple[List[dict], List[Image.Image]]:
    """
    Creates deterministic, 100% seamlessly periodic particle specs over LOOP_SECONDS.
    Every particle's x/y displacement over 1 full period is an integer multiple of w/h
    (or pure integer-harmonic sine wave), guaranteeing zero seam on loop!
    """
    rng = random.Random(f"chill1truc_{effect_id}_v1")
    scale = min(w, h) / 720.0
    dens = max(0.15, min(1.0, float(intensity)))
    particles: List[dict] = []
    sprites: List[Image.Image] = []

    if effect_id == "snow_fall":
        count = int(round(35 + 110 * dens))
        for _ in range(count):
            d = max(3, int(round(rng.uniform(4, 13) * scale)))
            alpha = int(round(rng.uniform(115, 235) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_soft_disc(d, (245, 250, 255), min(255, alpha), blur=max(0.8, d * 0.22)))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": rng.choice([0, 0, 1]),
                "vy_cycles": rng.choice([1, 1, 2]),
                "sway_amp": rng.uniform(12, 42) * scale,
                "sway_freq": rng.choice([1, 2]),
                "phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    elif effect_id == "rain_fall":
        count = int(round(45 + 135 * dens))
        for _ in range(count):
            length = max(14, int(round(rng.uniform(22, 54) * scale)))
            thick = max(1, int(round(rng.uniform(1.0, 2.1) * scale)))
            alpha = int(round(rng.uniform(80, 175) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_rain_streak(length, thick, (215, 232, 255), min(255, alpha)))
            vy_c = rng.choice([3, 4, 5])
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": -1,
                "vy_cycles": vy_c,
                "sway_amp": 0.0,
                "sway_freq": 1,
                "phase": 0.0,
                "sprite": sp_idx,
            })

    elif effect_id in ("sakura_petals", "autumn_leaves", "rose_petals"):
        count = int(round(22 + 58 * dens))
        if effect_id == "sakura_petals":
            palette = [(255, 183, 206), (255, 150, 188), (255, 210, 224), (248, 130, 172)]
            kind = "petal"
        elif effect_id == "autumn_leaves":
            palette = [(232, 118, 45), (214, 72, 42), (242, 168, 56), (186, 54, 38)]
            kind = "leaf"
        else:
            palette = [(210, 32, 68), (235, 64, 102), (176, 22, 52), (245, 105, 135)]
            kind = "petal"

        for _ in range(count):
            pw = max(6, int(round(rng.uniform(9, 18) * scale)))
            ph = max(9, int(round(pw * rng.uniform(1.3, 1.8))))
            color = rng.choice(palette)
            alpha = int(round(rng.uniform(155, 235) * (0.7 + 0.3 * dens)))
            # Pre-render 4 rotation frames per petal for smooth tumbling
            rot_frames = []
            base_ang = rng.uniform(0, 360)
            for k in range(4):
                rot_frames.append(len(sprites))
                sprites.append(_make_petal_sprite(pw, ph, color, min(255, alpha), base_ang + k * 45, kind=kind))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": rng.choice([0, 1]),
                "vy_cycles": rng.choice([1, 1, 2]),
                "sway_amp": rng.uniform(22, 65) * scale,
                "sway_freq": rng.choice([1, 2]),
                "phase": rng.uniform(0, math.tau),
                "rot_frames": rot_frames,
            })

    elif effect_id == "fireflies":
        count = int(round(18 + 52 * dens))
        palette = [(255, 235, 130), (255, 210, 95), (230, 255, 145)]
        for _ in range(count):
            d = max(5, int(round(rng.uniform(6, 15) * scale)))
            color = rng.choice(palette)
            sp_idx = len(sprites)
            sprites.append(_make_soft_disc(d, color, 230, blur=max(2.0, d * 0.45)))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": 0,
                "vy_cycles": 0,
                "sway_amp": rng.uniform(25, 85) * scale,
                "sway_y_amp": rng.uniform(18, 60) * scale,
                "sway_freq": rng.choice([1, 2]),
                "phase": rng.uniform(0, math.tau),
                "pulse_freq": rng.choice([1, 2, 3]),
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    elif effect_id == "bokeh_lights":
        count = int(round(12 + 34 * dens))
        palette = [(255, 224, 175), (255, 190, 215), (190, 225, 255), (255, 240, 210)]
        for _ in range(count):
            d = max(18, int(round(rng.uniform(28, 86) * scale)))
            color = rng.choice(palette)
            alpha = int(round(rng.uniform(35, 85) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_soft_disc(d, color, min(140, alpha), blur=max(4.0, d * 0.22)))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": 0,
                "vy_cycles": -1,
                "sway_amp": rng.uniform(15, 50) * scale,
                "sway_freq": 1,
                "phase": rng.uniform(0, math.tau),
                "pulse_freq": 1,
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    elif effect_id == "starlight_twinkle":
        count = int(round(28 + 80 * dens))
        for _ in range(count):
            d = max(4, int(round(rng.uniform(5, 14) * scale)))
            color = rng.choice([(255, 255, 255), (225, 240, 255), (255, 236, 200)])
            sp_idx = len(sprites)
            sprites.append(_make_petal_sprite(d, d, color, 235, 0, kind="star"))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h * 0.78),
                "vx_cycles": 0,
                "vy_cycles": 0,
                "sway_amp": 0.0,
                "sway_freq": 1,
                "phase": 0.0,
                "pulse_freq": rng.choice([1, 2, 3]),
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })
        # 2 gentle shooting stars per 6s loop
        for s_idx in range(2):
            length = max(40, int(round(85 * scale)))
            sp_idx = len(sprites)
            sprites.append(_make_shooting_star(length, (240, 248, 255), 220))
            particles.append({
                "shooting": True,
                "start_t": 0.12 + s_idx * 0.48,
                "dur_t": 0.16,
                "x0": rng.uniform(w * 0.08, w * 0.52),
                "y0": rng.uniform(h * 0.05, h * 0.30),
                "dx": w * 0.38,
                "dy": h * 0.24,
                "sprite": sp_idx,
            })

    elif effect_id == "floating_dust":
        count = int(round(35 + 100 * dens))
        palette = [(255, 242, 210), (255, 230, 180), (245, 245, 255)]
        for _ in range(count):
            d = max(2, int(round(rng.uniform(3, 8) * scale)))
            color = rng.choice(palette)
            alpha = int(round(rng.uniform(70, 170) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_soft_disc(d, color, min(220, alpha), blur=max(0.7, d * 0.28)))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": rng.choice([0, 1]),
                "vy_cycles": rng.choice([0, -1]),
                "sway_amp": rng.uniform(12, 38) * scale,
                "sway_y_amp": rng.uniform(10, 30) * scale,
                "sway_freq": 1,
                "phase": rng.uniform(0, math.tau),
                "pulse_freq": rng.choice([1, 2]),
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    elif effect_id == "warm_embers":
        count = int(round(28 + 85 * dens))
        palette = [(255, 145, 40), (255, 195, 70), (255, 95, 35), (255, 225, 125)]
        for _ in range(count):
            d = max(3, int(round(rng.uniform(4, 10) * scale)))
            color = rng.choice(palette)
            alpha = int(round(rng.uniform(140, 240) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_soft_disc(d, color, min(255, alpha), blur=max(1.2, d * 0.35)))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": rng.choice([0, 0, 1]),
                "vy_cycles": rng.choice([-1, -2]),
                "sway_amp": rng.uniform(16, 48) * scale,
                "sway_freq": rng.choice([1, 2]),
                "phase": rng.uniform(0, math.tau),
                "pulse_freq": rng.choice([2, 3]),
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    elif effect_id == "heart_bokeh":
        count = int(round(16 + 44 * dens))
        palette = [(255, 90, 155), (255, 145, 190), (255, 55, 125), (255, 185, 215)]
        for _ in range(count):
            d = max(12, int(round(rng.uniform(14, 34) * scale)))
            color = rng.choice(palette)
            alpha = int(round(rng.uniform(95, 190) * (0.65 + 0.35 * dens)))
            sp_idx = len(sprites)
            sprites.append(_make_petal_sprite(d, d, color, min(230, alpha), rng.uniform(-18, 18), kind="heart"))
            particles.append({
                "x0": rng.uniform(0, w),
                "y0": rng.uniform(0, h),
                "vx_cycles": 0,
                "vy_cycles": -1,
                "sway_amp": rng.uniform(16, 44) * scale,
                "sway_freq": 1,
                "phase": rng.uniform(0, math.tau),
                "pulse_freq": 1,
                "pulse_phase": rng.uniform(0, math.tau),
                "sprite": sp_idx,
            })

    else:
        custom = get_custom_motion(effect_id)
        if custom:
            cp = custom.get("params") or {}
            shape = str(cp.get("shape", "disc"))
            direction = str(cp.get("direction", "down"))
            speed = float(cp.get("speed", 1.0))
            size_mult = float(cp.get("size", 1.0))
            wind = float(cp.get("wind", 0.0))
            op = float(cp.get("opacity", 0.8))
            hex_c = str(cp.get("color", "#FFFFFF")).lstrip("#")
            if len(hex_c) == 3:
                hex_c = "".join(c * 2 for c in hex_c)
            try:
                rgb = (int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16))
            except Exception:
                rgb = (255, 255, 255)

            count = int(round(24 + 80 * dens))
            vy_base = max(1, int(round(speed * (3 if shape == "rain" else 1.3))))
            vy_cycles = vy_base if direction == "down" else (-vy_base if direction == "up" else 0)
            vx_cycles = int(round(wind * 2))

            for _ in range(count):
                alpha = min(255, max(25, int(round(rng.uniform(135, 240) * op * (0.65 + 0.35 * dens)))))
                if shape == "rain":
                    length = max(12, int(round(rng.uniform(20, 48) * scale * size_mult)))
                    thick = max(1, int(round(rng.uniform(1.0, 2.2) * scale * size_mult)))
                    sp_idx = len(sprites)
                    sprites.append(_make_rain_streak(length, thick, rgb, alpha))
                elif shape in ("petal", "leaf", "star", "heart"):
                    d = max(7, int(round(rng.uniform(10, 22) * scale * size_mult)))
                    ph = int(d * 1.45) if shape in ("petal", "leaf") else d
                    sp_idx = len(sprites)
                    sprites.append(_make_petal_sprite(d, ph, rgb, alpha, rng.uniform(-35, 35), kind=shape))
                else:
                    d = max(3, int(round(rng.uniform(5, 16) * scale * size_mult)))
                    sp_idx = len(sprites)
                    sprites.append(_make_soft_disc(d, rgb, alpha, blur=max(1.0, d * 0.28)))

                p_spec = {
                    "x0": rng.uniform(0, w),
                    "y0": rng.uniform(0, h),
                    "vx_cycles": vx_cycles,
                    "vy_cycles": vy_cycles,
                    "sway_amp": (0.0 if shape == "rain" else rng.uniform(14, 48) * scale),
                    "sway_freq": rng.choice([1, 2]),
                    "phase": rng.uniform(0, math.tau),
                    "sprite": sp_idx,
                }
                if direction == "float":
                    p_spec["sway_y_amp"] = rng.uniform(14, 46) * scale
                    p_spec["pulse_freq"] = rng.choice([1, 2])
                    p_spec["pulse_phase"] = rng.uniform(0, math.tau)
                particles.append(p_spec)

    return particles, sprites


def _draw_particles_on_frame(
    canvas: Image.Image,
    particles: List[dict],
    sprites: List[Image.Image],
    t_norm: float,
    w: int,
    h: int,
) -> None:
    """Draws one frame at normalized loop time t_norm in [0, 1)."""
    for p in particles:
        if p.get("shooting"):
            st = p["start_t"]
            dt = p["dur_t"]
            if st <= t_norm < st + dt:
                prog = (t_norm - st) / dt
                sp = sprites[p["sprite"]]
                x = int(p["x0"] + p["dx"] * prog - sp.width // 2)
                y = int(p["y0"] + p["dy"] * prog - sp.height // 2)
                canvas.alpha_composite(sp, (max(0, min(w - 1, x)), max(0, min(h - 1, y)))) if (
                    0 <= x <= w - sp.width and 0 <= y <= h - sp.height
                ) else _safe_composite(canvas, sp, x, y)
            continue

        # Pulse visibility check (for twinkling stars / fireflies / bokeh)
        if "pulse_freq" in p:
            val = 0.5 + 0.5 * math.sin(math.tau * p["pulse_freq"] * t_norm + p["pulse_phase"])
            if val < 0.22:
                continue

        x = (p["x0"] + p["vx_cycles"] * w * t_norm + p["sway_amp"] * math.sin(math.tau * p["sway_freq"] * t_norm + p["phase"])) % w
        y_sway = p.get("sway_y_amp", 0.0) * math.cos(math.tau * p["sway_freq"] * t_norm + p["phase"])
        y = (p["y0"] + p["vy_cycles"] * h * t_norm + y_sway) % h

        if "rot_frames" in p:
            rf = p["rot_frames"]
            idx = int((t_norm * 4 + p["phase"]) % len(rf))
            sp = sprites[rf[idx]]
        else:
            sp = sprites[p["sprite"]]

        ix = int(x) - sp.width // 2
        iy = int(y) - sp.height // 2
        _safe_composite(canvas, sp, ix, iy)


def _safe_composite(canvas: Image.Image, sprite: Image.Image, x: int, y: int) -> None:
    cw, ch = canvas.size
    sw, sh = sprite.size
    if x >= cw or y >= ch or x + sw <= 0 or y + sh <= 0:
        return
    sx0 = max(0, -x)
    sy0 = max(0, -y)
    sx1 = min(sw, cw - x)
    sy1 = min(sh, ch - y)
    dx = max(0, x)
    dy = max(0, y)
    if sx0 == 0 and sy0 == 0 and sx1 == sw and sy1 == sh:
        canvas.alpha_composite(sprite, (dx, dy))
    else:
        canvas.alpha_composite(sprite, (dx, dy), (sx0, sy0, sx1, sy1))


def render_particle_bg_loop(
    base_image_path: Path,
    effect_id: str,
    intensity: float,
    width: int,
    height: int,
    fps: int,
    work_dir: Path,
    vcodec_args: List[str],
    grain_fx: str = "",
    on_progress: Optional[Callable[[float, str], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> Path:
    """
    Renders a seamless LOOP_SECONDS MP4 clip of `base_image_path` + animated particles.
    To stay fast even on 2K/4K, particles render at <= 1280px (long edge) and FFmpeg upscales smoothly.
    """
    out_clip = work_dir / "particle_bg_loop.mp4"
    # Render canvas at crisp 1280-max-edge for fast PIL compositing, then scale to final width x height in FFmpeg
    long_edge = max(width, height)
    if long_edge > 1280:
        ratio = 1280.0 / long_edge
        rw = max(2, int(round(width * ratio)) // 2 * 2)
        rh = max(2, int(round(height * ratio)) // 2 * 2)
    else:
        rw, rh = width, height

    base_img = Image.open(base_image_path).convert("RGBA")
    if base_img.size != (rw, rh):
        base_img = base_img.resize((rw, rh), Image.LANCZOS)

    total_frames = max(24, int(round(LOOP_SECONDS * fps)))
    particles, sprites = _build_particles(effect_id, rw, rh, intensity)

    vf_parts = []
    if (rw, rh) != (width, height):
        vf_parts.append(f"scale={width}:{height}:flags=lanczos")
    if grain_fx:
        vf_parts.append(grain_fx)
    vf_parts.append("format=yuv420p")

    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        f"{rw}x{rh}",
        "-r",
        str(fps),
        "-i",
        "pipe:0",
        "-an",
        "-vf",
        ",".join(vf_parts),
        *vcodec_args,
        "-pix_fmt",
        "yuv420p",
        str(out_clip),
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f_idx in range(total_frames):
            if cancel_check and cancel_check():
                proc.terminate()
                raise InterruptedError("Đã hủy tiến trình.")
            frame = base_img.copy()
            _draw_particles_on_frame(frame, particles, sprites, f_idx / total_frames, rw, rh)
            proc.stdin.write(frame.tobytes())
            if on_progress and (f_idx % 12 == 0 or f_idx == total_frames - 1):
                on_progress((f_idx + 1) / total_frames, f"Đang tạo hiệu ứng động ({int((f_idx + 1) * 100 / total_frames)}%)...")
        proc.stdin.close()
        stderr_out = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
        proc.wait()
        if proc.returncode != 0 or not out_clip.exists():
            raise RuntimeError(f"Lỗi tạo clip hiệu ứng động: {stderr_out[-300:]}")
    except Exception:
        if proc.poll() is None:
            proc.terminate()
        raise

    return out_clip


def render_particle_alpha_loop(
    effect_id: str,
    intensity: float,
    width: int,
    height: int,
    fps: int,
    work_dir: Path,
    on_progress: Optional[Callable[[float, str], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> Path:
    """
    Renders a seamless LOOP_SECONDS transparent RGBA overlay clip (UtVideo AVI/MKV)
    for compositing on top of a looping video background.
    """
    out_clip = work_dir / "particle_alpha_loop.mkv"
    long_edge = max(width, height)
    if long_edge > 1280:
        ratio = 1280.0 / long_edge
        rw = max(2, int(round(width * ratio)) // 2 * 2)
        rh = max(2, int(round(height * ratio)) // 2 * 2)
    else:
        rw, rh = width, height

    total_frames = max(24, int(round(LOOP_SECONDS * fps)))
    particles, sprites = _build_particles(effect_id, rw, rh, intensity)

    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        f"{rw}x{rh}",
        "-r",
        str(fps),
        "-i",
        "pipe:0",
        "-an",
        "-c:v",
        "utvideo",
        "-pix_fmt",
        "rgba",
        str(out_clip),
    ]

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
    assert proc.stdin is not None
    empty = Image.new("RGBA", (rw, rh), (0, 0, 0, 0))
    try:
        for f_idx in range(total_frames):
            if cancel_check and cancel_check():
                proc.terminate()
                raise InterruptedError("Đã hủy tiến trình.")
            frame = empty.copy()
            _draw_particles_on_frame(frame, particles, sprites, f_idx / total_frames, rw, rh)
            proc.stdin.write(frame.tobytes())
            if on_progress and (f_idx % 12 == 0 or f_idx == total_frames - 1):
                on_progress((f_idx + 1) / total_frames, f"Đang tạo lớp hiệu ứng động ({int((f_idx + 1) * 100 / total_frames)}%)...")
        proc.stdin.close()
        stderr_out = proc.stderr.read().decode("utf-8", errors="replace") if proc.stderr else ""
        proc.wait()
        if proc.returncode != 0 or not out_clip.exists():
            raise RuntimeError(f"Lỗi tạo lớp hiệu ứng động: {stderr_out[-300:]}")
    except Exception:
        if proc.poll() is None:
            proc.terminate()
        raise

    return out_clip
