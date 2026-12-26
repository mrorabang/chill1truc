from __future__ import annotations

from pathlib import Path
from typing import Dict, Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = BACKEND_DIR / "assets"
FONTS_DIR = ASSETS_DIR / "fonts"
STORAGE_DIR = BACKEND_DIR / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
OUTPUTS_DIR = STORAGE_DIR / "outputs"
JOBS_DIR = STORAGE_DIR / "jobs"

for _d in (FONTS_DIR, UPLOADS_DIR, OUTPUTS_DIR, JOBS_DIR):
    _d.mkdir(parents=True, exist_ok=True)


FONTS: Dict[str, Dict[str, Any]] = {
    "dancing_script": {
        "id": "dancing_script",
        "label": "Dancing Script",
        "file": "DancingScript-Bold.ttf",
        "cssFamily": "ChillDancingScript",
        "category": "Viết tay",
    },
    "great_vibes": {
        "id": "great_vibes",
        "label": "Great Vibes",
        "file": "GreatVibes-Regular.ttf",
        "cssFamily": "ChillGreatVibes",
        "category": "Viết tay",
    },
    "playfair_italic": {
        "id": "playfair_italic",
        "label": "Playfair Italic",
        "file": "PlayfairDisplay-Italic.ttf",
        "cssFamily": "ChillPlayfairItalic",
        "category": "Serif nghiêng",
    },
    "playfair_regular": {
        "id": "playfair_regular",
        "label": "Playfair Display",
        "file": "PlayfairDisplay-Regular.ttf",
        "cssFamily": "ChillPlayfairRegular",
        "category": "Serif",
    },
    "lora_italic": {
        "id": "lora_italic",
        "label": "Lora Italic",
        "file": "Lora-Italic.ttf",
        "cssFamily": "ChillLoraItalic",
        "category": "Serif mềm",
    },
    "be_vietnam": {
        "id": "be_vietnam",
        "label": "Be Vietnam Pro",
        "file": "BeVietnamPro-Medium.ttf",
        "cssFamily": "ChillBeVietnam",
        "category": "Hiện đại",
    },
    "typewriter_mono": {
        "id": "typewriter_mono",
        "label": "Typewriter Mono",
        "file": "JetBrainsMono-Regular.ttf",
        "cssFamily": "ChillTypewriterMono",
        "category": "Máy đánh chữ",
    },
}


EFFECTS: Dict[str, Dict[str, Any]] = {
    "none": {
        "id": "none",
        "label": "Nguyên bản",
        "description": "Giữ nguyên màu sắc ảnh/clip gốc",
    },
    "vintage_film": {
        "id": "vintage_film",
        "label": "Vintage Film",
        "description": "Hạt phim 35mm, tối góc nhẹ và tương phản trầm ấm",
    },
    "retro_vhs": {
        "id": "retro_vhs",
        "label": "Retro VHS",
        "description": "Lệch màu băng từ, sọc quét nhẹ và màu hoài cổ",
    },
    "camcorder_hud": {
        "id": "camcorder_hud",
        "label": "Camcorder 90s",
        "description": "Khung máy quay đêm kèm hạt nhiễu phim cổ điển",
    },
    "warm_nostalgia": {
        "id": "warm_nostalgia",
        "label": "Warm Nostalgia",
        "description": "Ánh đèn vàng ấm, mờ dịu hợp nhạc đêm khuya",
    },
    "rainy_vignette": {
        "id": "rainy_vignette",
        "label": "Đêm Mưa Lạnh",
        "description": "Tông xanh trầm, tối viền sâu tôn chữ trắng",
    },
    "lofi_grain": {
        "id": "lofi_grain",
        "label": "Lo-fi Dust",
        "description": "Hạt nhiễu mịn kiểu băng cassette, dịu mắt",
    },
    "soft_blur": {
        "id": "soft_blur",
        "label": "Mờ Ảo Chill",
        "description": "Làm mờ mịn hậu cảnh, tôn chữ trắng rõ nét",
    },
    "black_white": {
        "id": "black_white",
        "label": "Đen Trắng Noir",
        "description": "Phim đen trắng tương phản sâu đầy cảm xúc",
    },
    "sepia_old": {
        "id": "sepia_old",
        "label": "Ảnh Cũ 70s",
        "description": "Ngả nâu hoài niệm kiểu thước phim xưa",
    },
    "cyber_night": {
        "id": "cyber_night",
        "label": "Đêm Neon",
        "description": "Tông xanh tím lạnh hiện đại hợp nhạc đêm",
    },
    "golden_hour": {
        "id": "golden_hour",
        "label": "Hoàng Hôn Ấm",
        "description": "Ánh nắng chiều mật ong dịu nhẹ, thư giãn",
    },
    "faded_matte": {
        "id": "faded_matte",
        "label": "Matte Indie",
        "description": "Màu phai nhẹ, nâng vùng tối kiểu film indie",
    },
    "dark_mood_quote": {
        "id": "dark_mood_quote",
        "label": "Tối Sâu Tâm Trạng",
        "description": "Nền tối sâu, mờ nhẹ, tông trầm nổi bật chữ lyrics trắng",
    },
}


MOTION_EFFECTS: Dict[str, Dict[str, Any]] = {
    "none": {
        "id": "none",
        "label": "Không có",
        "description": "Tắt hiệu ứng hạt chuyển động",
    },
    "snow_fall": {
        "id": "snow_fall",
        "label": "Tuyết rơi",
        "description": "Bông tuyết trắng mịn rơi chậm đung đưa theo gió",
    },
    "rain_fall": {
        "id": "rain_fall",
        "label": "Mưa bay",
        "description": "Hạt mưa nghiêng nhẹ mang không khí đêm mưa chill",
    },
    "sakura_petals": {
        "id": "sakura_petals",
        "label": "Hoa anh đào",
        "description": "Cánh hoa anh đào hồng phấn bay lượn lãng mạn",
    },
    "fireflies": {
        "id": "fireflies",
        "label": "Đom đóm đêm",
        "description": "Đốm sáng vàng ấm bay lượn nhấp nháy giữa đêm",
    },
    "autumn_leaves": {
        "id": "autumn_leaves",
        "label": "Lá thu rơi",
        "description": "Lá vàng cam đỏ bay xoay nhẹ kiểu chiều thu",
    },
    "bokeh_lights": {
        "id": "bokeh_lights",
        "label": "Bokeh lung linh",
        "description": "Vòng sáng mờ ảo trôi chậm tạo chiều sâu điện ảnh",
    },
    "starlight_twinkle": {
        "id": "starlight_twinkle",
        "label": "Sao lấp lánh",
        "description": "Bầu trời sao nhấp nháy kèm sao băng lướt nhẹ",
    },
    "floating_dust": {
        "id": "floating_dust",
        "label": "Bụi ánh sáng",
        "description": "Hạt bụi vàng mịn lơ lửng kiểu lofi hoài niệm",
    },
    "warm_embers": {
        "id": "warm_embers",
        "label": "Tia lửa ấm",
        "description": "Tàn lửa cam vàng bay lên ấm áp hợp nhạc đêm",
    },
    "rose_petals": {
        "id": "rose_petals",
        "label": "Cánh hoa hồng",
        "description": "Cánh hoa hồng đỏ thẫm rơi chậm đầy cảm xúc",
    },
    "heart_bokeh": {
        "id": "heart_bokeh",
        "label": "Trái tim bay",
        "description": "Trái tim hồng phát sáng bay nhẹ hợp nhạc tình yêu",
    },
}


AUDIO_EFFECTS: Dict[str, Dict[str, Any]] = {
    "none": {
        "id": "none",
        "label": "Nguyên bản",
    },
    "lofi_muffled": {
        "id": "lofi_muffled",
        "label": "Lo-fi Mờ ấm (Lowpass)",
    },
    "chill_reverb": {
        "id": "chill_reverb",
        "label": "Vọng nhẹ (Chill Echo)",
    },
    "slowed_chill": {
        "id": "slowed_chill",
        "label": "Slowed + Vọng (0.9x)",
    },
    "fade_edges": {
        "id": "fade_edges",
        "label": "Mờ đầu/cuối bài (Fade 2s)",
    },
}


FORMAT_DIMENSIONS: Dict[str, Dict[str, tuple[int, int]]] = {
    "youtube_16_9": {
        "720p": (1280, 720),
        "1080p": (1920, 1080),
        "1440p": (2560, 1440),
        "2160p": (3840, 2160),
    },
    "tiktok_9_16": {
        "720p": (720, 1280),
        "1080p": (1080, 1920),
        "1440p": (1440, 2560),
        "2160p": (2160, 3840),
    },
}


def get_font_path(font_id: str) -> Path:
    info = FONTS.get(font_id) or FONTS["dancing_script"]
    path = FONTS_DIR / info["file"]
    if not path.exists():
        # Fallback to first existing font
        for item in FONTS.values():
            candidate = FONTS_DIR / item["file"]
            if candidate.exists():
                return candidate
    return path


def get_dimensions(format_preset: str, resolution: str) -> tuple[int, int]:
    fmt = FORMAT_DIMENSIONS.get(format_preset) or FORMAT_DIMENSIONS["youtube_16_9"]
    return fmt.get(resolution) or fmt["1080p"]
