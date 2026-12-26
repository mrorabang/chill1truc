from __future__ import annotations

import math
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from .audio_processor import PreparedTrack
from .presets import get_font_path


_LRC_LINE_RE = re.compile(r"^\s*\[(\d{1,2}):(\d{2})(?:[\.:](\d{1,3}))?\]\s*(.*)$")


def _hex_to_rgba(hex_color: str, opacity: float = 1.0) -> Tuple[int, int, int, int]:
    c = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        c = "FFFFFF"
    try:
        r = int(c[0:2], 16)
        g = int(c[2:4], 16)
        b = int(c[4:6], 16)
    except ValueError:
        r, g, b = 255, 255, 255
    a = max(0, min(255, int(round(opacity * 255))))
    return (r, g, b, a)


def _load_font(font_id: str, size_px: int) -> ImageFont.FreeTypeFont:
    path = get_font_path(font_id)
    return ImageFont.truetype(str(path), max(10, int(round(size_px))))


def _measure_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont) -> Tuple[int, int]:
    if not text:
        return (0, 0)
    bbox = draw.textbbox((0, 0), text, font=font)
    return (bbox[2] - bbox[0], bbox[3] - bbox[1])


def _wrap_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.FreeTypeFont,
    max_width: int,
) -> List[str]:
    lines: List[str] = []
    for raw_line in text.splitlines():
        raw_line = raw_line.strip()
        if not raw_line:
            lines.append("")
            continue
        words = raw_line.split()
        current = words[0]
        for word in words[1:]:
            candidate = f"{current} {word}"
            w, _ = _measure_text(draw, candidate, font)
            if w <= max_width:
                current = candidate
            else:
                lines.append(current)
                current = word
        lines.append(current)
    return lines


def _draw_text_with_shadow(
    canvas: Image.Image,
    xy: Tuple[float, float],
    text: str,
    font: ImageFont.FreeTypeFont,
    fill: Tuple[int, int, int, int],
    anchor: str = "mm",
    shadow: bool = True,
    shadow_blur: int = 10,
) -> None:
    if not text:
        return
    if shadow:
        shadow_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        sdraw = ImageDraw.Draw(shadow_layer)
        shadow_alpha = min(210, int(fill[3] * 0.72))
        sdraw.text(
            (xy[0], xy[1] + max(2, shadow_blur // 3)),
            text,
            font=font,
            fill=(0, 0, 0, shadow_alpha),
            anchor=anchor,
        )
        shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=max(2, shadow_blur // 2)))
        canvas.alpha_composite(shadow_layer)

    draw = ImageDraw.Draw(canvas)
    draw.text(xy, text, font=font, fill=fill, anchor=anchor)


def _draw_bottom_gradient(canvas: Image.Image, strength: float = 0.42) -> None:
    w, h = canvas.size
    grad_h = int(h * 0.34)
    if grad_h <= 0:
        return
    grad = Image.new("RGBA", (1, grad_h), (0, 0, 0, 0))
    px = grad.load()
    for y in range(grad_h):
        t = y / max(1, grad_h - 1)
        alpha = int(round((t ** 1.6) * 255 * strength))
        px[0, y] = (0, 0, 0, alpha)
    grad = grad.resize((w, grad_h), Image.Resampling.BILINEAR)
    canvas.alpha_composite(grad, (0, h - grad_h))


def _draw_camcorder_hud(canvas: Image.Image, intensity: float) -> None:
    w, h = canvas.size
    alpha = max(30, min(220, int(round(190 * max(0.15, intensity)))))
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    pad = int(min(w, h) * 0.055)
    arm = int(min(w, h) * 0.045)
    stroke = max(2, int(min(w, h) * 0.0025))
    hud_col = (242, 240, 232, alpha)
    rec_col = (226, 76, 65, alpha)

    # 4 corner brackets
    corners = [
        ((pad, pad), (pad + arm, pad), (pad, pad + arm)),
        ((w - pad, pad), (w - pad - arm, pad), (w - pad, pad + arm)),
        ((pad, h - pad), (pad + arm, h - pad), (pad, h - pad - arm)),
        ((w - pad, h - pad), (w - pad - arm, h - pad), (w - pad, h - pad - arm)),
    ]
    for c, p1, p2 in corners:
        draw.line([p1, c, p2], fill=hud_col, width=stroke)

    # REC label top-left (pulsing red dot is drawn dynamically by FFmpeg)
    hud_font = _load_font("be_vietnam", max(16, int(min(w, h) * 0.024)))
    dot_r = max(5, int(min(w, h) * 0.008))
    dot_x = pad + arm + dot_r * 2
    dot_y = pad + dot_r + stroke
    draw.text((dot_x + dot_r * 2, dot_y), "REC", font=hud_font, fill=hud_col, anchor="lm")
    draw.text((w - pad - arm, dot_y), "SP  PLAY", font=hud_font, fill=hud_col, anchor="rm")

    canvas.alpha_composite(layer)


def parse_lrc_segments(lyrics_text: str, track_duration: float) -> Optional[List[Tuple[float, str]]]:
    """
    If lyrics_text contains [mm:ss] LRC timestamps, returns a list of (duration_sec, display_text)
    segments covering track_duration. Otherwise returns None (plain static lyrics).
    """
    if not lyrics_text or "[" not in lyrics_text:
        return None
    timed: List[Tuple[float, str]] = []
    for raw in lyrics_text.splitlines():
        m = _LRC_LINE_RE.match(raw)
        if not m:
            continue
        mins = int(m.group(1))
        secs = int(m.group(2))
        frac = m.group(3)
        ms = 0.0
        if frac:
            ms = int(frac) / (10 ** len(frac))
        t_sec = mins * 60 + secs + ms
        text = m.group(4).strip()
        if t_sec < track_duration:
            timed.append((t_sec, text))
    if len(timed) < 2:
        return None

    timed.sort(key=lambda x: x[0])
    segments: List[Tuple[float, str]] = []
    if timed[0][0] > 0.15:
        segments.append((timed[0][0], ""))
    for i, (t_start, text) in enumerate(timed):
        t_end = timed[i + 1][0] if i + 1 < len(timed) else track_duration
        seg_dur = max(0.15, t_end - t_start)
        segments.append((seg_dur, text))
    return segments


@dataclass
class SlideSegment:
    image_path: Path
    duration: float


def _render_single_overlay(
    width: int,
    height: int,
    active_track: PreparedTrack,
    all_tracks: List[PreparedTrack],
    config: Dict,
    lyrics_override: Optional[str] = None,
) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    scale = min(width, height) / 1080.0

    # Subtle bottom gradient when tracklist is shown
    tracklist_cfg = config.get("tracklist", {})
    if tracklist_cfg.get("enabled", True):
        _draw_bottom_gradient(canvas, strength=0.40)

    # Optional Camcorder HUD
    if config.get("effect") == "camcorder_hud":
        _draw_camcorder_hud(canvas, float(config.get("effectIntensity", 0.5)))

    # 1. Active Track Title
    title_cfg = config.get("title", {})
    if title_cfg.get("enabled", True):
        title_text = active_track.title
        tx = float(title_cfg.get("x", 0.5)) * width
        ty = float(title_cfg.get("y", 0.44)) * height
        base_size = int(round(float(title_cfg.get("fontSize", 96)) * scale))
        font_id = title_cfg.get("font", "dancing_script")
        color = _hex_to_rgba(title_cfg.get("color", "#FFFFFF"), float(title_cfg.get("opacity", 1.0)))
        shadow = bool(title_cfg.get("shadow", True))

        max_title_w = int(width * 0.84)
        draw_tmp = ImageDraw.Draw(canvas)
        size = base_size
        font = _load_font(font_id, size)
        tw, _ = _measure_text(draw_tmp, title_text, font)
        while tw > max_title_w and size > int(34 * scale):
            size = max(int(34 * scale), int(size * 0.9))
            font = _load_font(font_id, size)
            tw, _ = _measure_text(draw_tmp, title_text, font)

        if tw > max_title_w:
            wrapped = _wrap_text(draw_tmp, title_text, font, max_title_w)
            line_h = int(size * 1.24)
            total_h = line_h * len(wrapped)
            start_y = ty - total_h / 2 + line_h / 2
            for idx, line in enumerate(wrapped):
                _draw_text_with_shadow(
                    canvas,
                    (tx, start_y + idx * line_h),
                    line,
                    font,
                    color,
                    anchor="mm",
                    shadow=shadow,
                    shadow_blur=max(6, int(14 * scale)),
                )
        else:
            _draw_text_with_shadow(
                canvas,
                (tx, ty),
                title_text,
                font,
                color,
                anchor="mm",
                shadow=shadow,
                shadow_blur=max(6, int(14 * scale)),
            )

    # 2. Lyrics block (if enabled)
    lyrics_cfg = config.get("lyrics", {})
    if lyrics_cfg.get("enabled", False):
        raw_lyrics = (
            lyrics_override
            if lyrics_override is not None
            else (active_track.lyrics or lyrics_cfg.get("globalText", "") or "")
        ).strip()
        if raw_lyrics:
            lx = float(lyrics_cfg.get("x", 0.5)) * width
            ly = float(lyrics_cfg.get("y", 0.62)) * height
            lsize = int(round(float(lyrics_cfg.get("fontSize", 34)) * scale))
            lfont_id = lyrics_cfg.get("font", "lora_italic")
            lcolor = _hex_to_rgba(
                lyrics_cfg.get("color", "#F5F3EB"),
                float(lyrics_cfg.get("opacity", 0.92)),
            )
            lalign = lyrics_cfg.get("align", "center")
            lshadow = bool(lyrics_cfg.get("shadow", True))
            lmax_w = int(width * float(lyrics_cfg.get("maxWidth", 0.78)))

            lfont = _load_font(lfont_id, lsize)
            draw_tmp = ImageDraw.Draw(canvas)
            wrapped_lines = _wrap_text(draw_tmp, raw_lyrics, lfont, lmax_w)

            # Auto-shrink font size slightly only if lyrics block is taller than 88% of frame height,
            # so NO words or lines are ever cut off.
            min_lsize = max(14, int(round(16 * scale)))
            line_h = int(lsize * 1.42)
            total_h = line_h * max(1, len(wrapped_lines))
            max_block_h = int(height * 0.88)
            while total_h > max_block_h and lsize > min_lsize:
                lsize = max(min_lsize, int(lsize * 0.9))
                lfont = _load_font(lfont_id, lsize)
                wrapped_lines = _wrap_text(draw_tmp, raw_lyrics, lfont, lmax_w)
                line_h = int(lsize * 1.42)
                total_h = line_h * max(1, len(wrapped_lines))

            start_y = ly - total_h / 2 + line_h / 2
            top_margin = max(20, int(height * 0.04))
            if start_y - line_h / 2 < top_margin:
                start_y = top_margin + line_h / 2
            bottom_limit = height - top_margin
            if start_y + (len(wrapped_lines) - 1) * line_h + line_h / 2 > bottom_limit:
                start_y = max(top_margin + line_h / 2, bottom_limit - (len(wrapped_lines) - 1) * line_h - line_h / 2)

            anchor_map = {"left": "lm", "center": "mm", "right": "rm"}
            anchor = anchor_map.get(lalign, "mm")
            draw_x = lx
            if lalign == "left":
                draw_x = lx - lmax_w / 2
            elif lalign == "right":
                draw_x = lx + lmax_w / 2

            # Optional dark backdrop behind lyrics block (soft radial/pill glow or rounded box)
            bg_opacity = max(0.0, min(1.0, float(lyrics_cfg.get("bgOpacity", 0.0))))
            bg_style = str(lyrics_cfg.get("bgStyle", "soft") or "soft")
            if bg_opacity > 0.01 and wrapped_lines:
                max_line_w = max((_measure_text(draw_tmp, ln, lfont)[0] for ln in wrapped_lines if ln), default=0)
                pad_x = int(max(24, 36 * scale))
                pad_y = int(max(16, 26 * scale))
                block_w = min(width - 20, max_line_w + pad_x * 2)
                block_h = total_h + pad_y * 2
                if lalign == "left":
                    bx0 = draw_x - pad_x
                elif lalign == "right":
                    bx0 = draw_x - max_line_w - pad_x
                else:
                    bx0 = lx - block_w / 2
                by0 = start_y - line_h / 2 - pad_y
                bx1 = bx0 + block_w
                by1 = by0 + block_h

                bg_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
                bdraw = ImageDraw.Draw(bg_layer)
                alpha_val = int(round(235 * bg_opacity))
                radius = int(max(12, 22 * scale))
                bdraw.rounded_rectangle(
                    (bx0, by0, bx1, by1),
                    radius=radius,
                    fill=(6, 6, 8, alpha_val),
                )
                if bg_style == "soft":
                    bg_layer = bg_layer.filter(ImageFilter.GaussianBlur(radius=max(14, int(34 * scale))))
                canvas.alpha_composite(bg_layer)

            for idx, line in enumerate(wrapped_lines):
                if not line:
                    continue
                _draw_text_with_shadow(
                    canvas,
                    (draw_x, start_y + idx * line_h),
                    line,
                    lfont,
                    lcolor,
                    anchor=anchor,
                    shadow=lshadow,
                    shadow_blur=max(4, int(10 * scale)),
                )

    # 3. Bottom Tracklist (if enabled)
    if tracklist_cfg.get("enabled", True) and all_tracks:
        tlx = float(tracklist_cfg.get("x", 0.5)) * width
        tly = float(tracklist_cfg.get("y", 0.87)) * height
        base_tl_size = int(round(float(tracklist_cfg.get("fontSize", 26)) * scale))
        tl_font_id = tracklist_cfg.get("font", "playfair_italic")
        tl_opacity = float(tracklist_cfg.get("opacity", 0.92))
        tl_color_hex = tracklist_cfg.get("color", "#FFFFFF")
        tl_shadow = bool(tracklist_cfg.get("shadow", True))
        highlight_active = bool(tracklist_cfg.get("highlightActive", False))

        is_portrait = height > width
        n = len(all_tracks)
        if is_portrait:
            # Portrait 9:16: 2 items per row so text stays readable
            per_row = 2 if n > 2 else n
            rows = [all_tracks[i : i + per_row] for i in range(0, n, per_row)]
        else:
            # Landscape 16:9: 2 balanced rows (or 3 rows if > 10 tracks)
            num_rows = 1 if n <= 4 else (2 if n <= 10 else 3)
            per_row = math.ceil(n / num_rows)
            rows = [all_tracks[i : i + per_row] for i in range(0, n, per_row)]

        max_row_w = int(width * 0.88)
        sep = "    "
        size = base_tl_size
        draw_tmp = ImageDraw.Draw(canvas)

        # Auto-fit tracklist font size so widest row fits inside max_row_w
        tl_font = _load_font(tl_font_id, size)
        while size > int(15 * scale):
            widest = 0
            for row in rows:
                row_str = sep.join(f"{t.index}. {t.title}" for t in row)
                rw, _ = _measure_text(draw_tmp, row_str, tl_font)
                widest = max(widest, rw)
            if widest <= max_row_w:
                break
            size = max(int(15 * scale), int(size * 0.9))
            tl_font = _load_font(tl_font_id, size)

        line_h = int(size * 1.65)
        total_h = line_h * len(rows)
        start_y = tly - total_h / 2 + line_h / 2
        sep_w, _ = _measure_text(draw_tmp, sep, tl_font)

        for r_idx, row in enumerate(rows):
            items = [(t, f"{t.index}. {t.title}") for t in row]
            widths = [_measure_text(draw_tmp, label, tl_font)[0] for _, label in items]
            row_total_w = sum(widths) + sep_w * max(0, len(items) - 1)
            cursor_x = tlx - row_total_w / 2
            row_y = start_y + r_idx * line_h

            for (track_item, label), item_w in zip(items, widths):
                is_active = track_item.index == active_track.index
                if highlight_active:
                    item_alpha = tl_opacity if is_active else tl_opacity * 0.58
                else:
                    item_alpha = tl_opacity
                col = _hex_to_rgba(tl_color_hex, item_alpha)
                _draw_text_with_shadow(
                    canvas,
                    (cursor_x, row_y),
                    label,
                    tl_font,
                    col,
                    anchor="lm",
                    shadow=tl_shadow,
                    shadow_blur=max(3, int(8 * scale)),
                )
                if highlight_active and is_active:
                    d_line = ImageDraw.Draw(canvas)
                    ul_y = row_y + int(size * 0.65)
                    d_line.line(
                        [(cursor_x, ul_y), (cursor_x + item_w, ul_y)],
                        fill=col,
                        width=max(2, int(2 * scale)),
                    )
                cursor_x += item_w + sep_w

    # 4. Channel Name Watermark (if enabled)
    channel_cfg = config.get("channelName", {})
    if channel_cfg.get("enabled", False):
        ch_text = (channel_cfg.get("text") or "").strip()
        if ch_text:
            cx = float(channel_cfg.get("x", 0.12)) * width
            cy = float(channel_cfg.get("y", 0.09)) * height
            csize = int(round(float(channel_cfg.get("fontSize", 28)) * scale))
            cfont = _load_font(channel_cfg.get("font", "be_vietnam"), csize)
            ccolor = _hex_to_rgba(
                channel_cfg.get("color", "#FFFFFF"),
                float(channel_cfg.get("opacity", 0.88)),
            )
            cshadow = bool(channel_cfg.get("shadow", True))
            _draw_text_with_shadow(
                canvas,
                (cx, cy),
                ch_text,
                cfont,
                ccolor,
                anchor="mm",
                shadow=cshadow,
                shadow_blur=max(3, int(8 * scale)),
            )

    # 5. PNG Logo Watermark (if enabled & uploaded)
    logo_cfg = config.get("logo", {})
    logo_path_str = logo_cfg.get("filePath")
    if logo_cfg.get("enabled", False) and logo_path_str:
        lp = Path(logo_path_str)
        if lp.exists():
            try:
                logo_img = Image.open(lp).convert("RGBA")
                target_h = max(16, int(round(float(logo_cfg.get("size", 120)) * scale)))
                lw, lh = logo_img.size
                if lw > 0 and lh > 0:
                    ratio = target_h / float(lh)
                    new_w = max(1, int(round(lw * ratio)))
                    new_h = max(1, target_h)
                    # Keep width sane on narrow frames
                    max_logo_w = int(width * 0.45)
                    if new_w > max_logo_w:
                        fit_r = max_logo_w / float(new_w)
                        new_w = max_logo_w
                        new_h = max(1, int(round(new_h * fit_r)))
                    logo_img = logo_img.resize((new_w, new_h), Image.Resampling.LANCZOS)

                    l_opacity = max(0.05, min(1.0, float(logo_cfg.get("opacity", 0.9))))
                    if l_opacity < 0.999:
                        r, g, b, a = logo_img.split()
                        a = a.point(lambda px: int(round(px * l_opacity)))
                        logo_img = Image.merge("RGBA", (r, g, b, a))

                    lx = float(logo_cfg.get("x", 0.90)) * width
                    ly = float(logo_cfg.get("y", 0.11)) * height
                    paste_x = int(round(lx - new_w / 2))
                    paste_y = int(round(ly - new_h / 2))

                    if bool(logo_cfg.get("shadow", False)):
                        alpha_mask = logo_img.split()[3]
                        sh_pad = max(6, int(10 * scale))
                        sh_layer = Image.new("RGBA", (new_w + sh_pad * 2, new_h + sh_pad * 2), (0, 0, 0, 0))
                        sh_solid = Image.new("RGBA", (new_w, new_h), (0, 0, 0, int(160 * l_opacity)))
                        sh_layer.paste(sh_solid, (sh_pad, sh_pad), mask=alpha_mask)
                        sh_layer = sh_layer.filter(ImageFilter.GaussianBlur(radius=max(2, int(6 * scale))))
                        canvas.alpha_composite(
                            sh_layer,
                            (paste_x - sh_pad, paste_y - sh_pad + max(2, int(3 * scale))),
                        )

                    canvas.alpha_composite(logo_img, (paste_x, paste_y))
            except Exception:
                pass

    return canvas


def render_overlay_slides(
    tracks: List[PreparedTrack],
    width: int,
    height: int,
    config: Dict,
    work_dir: Path,
    on_progress=None,
    cancel_check=None,
    base_image_path: Optional[Path] = None,
) -> List[SlideSegment]:
    slides_dir = work_dir / "slides"
    slides_dir.mkdir(parents=True, exist_ok=True)

    base_img: Optional[Image.Image] = None
    if base_image_path and base_image_path.exists():
        base_img = Image.open(base_image_path).convert("RGBA")
        if base_img.size != (width, height):
            base_img = base_img.resize((width, height), Image.Resampling.LANCZOS)

    segments: List[SlideSegment] = []
    lyrics_cfg = config.get("lyrics", {})
    lyrics_enabled = bool(lyrics_cfg.get("enabled", False))
    global_lyrics = (lyrics_cfg.get("globalText", "") or "").strip()

    slide_counter = 0
    total_tracks = len(tracks)

    def _save_slide(overlay_img: Image.Image, counter: int) -> Path:
        if base_img is not None:
            comp = base_img.copy()
            comp.alpha_composite(overlay_img)
            out_path = slides_dir / f"slide_{counter:04d}.jpg"
            comp.convert("RGB").save(out_path, format="JPEG", quality=95, subsampling=0)
            return out_path
        out_path = slides_dir / f"slide_{counter:04d}.png"
        overlay_img.save(out_path, format="PNG", compress_level=1)
        return out_path

    for idx, track in enumerate(tracks):
        if cancel_check and cancel_check():
            raise InterruptedError("Đã hủy tiến trình.")

        if on_progress:
            on_progress(
                idx / max(total_tracks, 1),
                f"Đang vẽ slide ({idx + 1}/{total_tracks}): {track.title}",
            )

        effective_lyrics = (track.lyrics or global_lyrics).strip() if lyrics_enabled else ""
        lrc_segs = parse_lrc_segments(effective_lyrics, track.slide_duration) if effective_lyrics else None

        if lrc_segs:
            for seg_dur, seg_text in lrc_segs:
                slide_counter += 1
                img = _render_single_overlay(
                    width, height, track, tracks, config, lyrics_override=seg_text
                )
                out_path = _save_slide(img, slide_counter)
                segments.append(SlideSegment(image_path=out_path, duration=seg_dur))
        else:
            slide_counter += 1
            img = _render_single_overlay(width, height, track, tracks, config)
            out_path = _save_slide(img, slide_counter)
            segments.append(SlideSegment(image_path=out_path, duration=track.slide_duration))

    if on_progress:
        on_progress(1.0, f"Đã vẽ xong {slide_counter} slide.")

    return segments
