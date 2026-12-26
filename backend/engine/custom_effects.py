from __future__ import annotations

import json
import threading
import uuid
from typing import Dict, List, Optional

from .presets import STORAGE_DIR


_CUSTOM_FX_FILE = STORAGE_DIR / "custom_effects.json"
_LOCK = threading.Lock()


def _read_store() -> Dict[str, List[Dict]]:
    if not _CUSTOM_FX_FILE.exists():
        return {"colorEffects": [], "motionEffects": []}
    try:
        data = json.loads(_CUSTOM_FX_FILE.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            return {"colorEffects": [], "motionEffects": []}
        return {
            "colorEffects": data.get("colorEffects") if isinstance(data.get("colorEffects"), list) else [],
            "motionEffects": data.get("motionEffects") if isinstance(data.get("motionEffects"), list) else [],
        }
    except Exception:
        return {"colorEffects": [], "motionEffects": []}


def _write_store(data: Dict[str, List[Dict]]) -> None:
    tmp = _CUSTOM_FX_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_CUSTOM_FX_FILE)


def list_custom_effects() -> Dict[str, List[Dict]]:
    with _LOCK:
        return _read_store()


def get_custom_color(effect_id: str) -> Optional[Dict]:
    if not effect_id or not str(effect_id).startswith("custom_color_"):
        return None
    with _LOCK:
        for item in _read_store()["colorEffects"]:
            if item.get("id") == effect_id:
                return item
    return None


def get_custom_motion(effect_id: str) -> Optional[Dict]:
    if not effect_id or not str(effect_id).startswith("custom_motion_"):
        return None
    with _LOCK:
        for item in _read_store()["motionEffects"]:
            if item.get("id") == effect_id:
                return item
    return None


def create_custom_effect(kind: str, label: str, description: str, params: Dict) -> Dict:
    clean_label = str(label or "").strip()[:40]
    if not clean_label:
        raise ValueError("Hãy nhập tên hiệu ứng.")

    clean_desc = str(description or "").strip()[:90]
    if kind == "color":
        item = {
            "id": f"custom_color_{uuid.uuid4().hex[:8]}",
            "kind": "color",
            "isCustom": True,
            "label": clean_label,
            "description": clean_desc or "Bộ lọc màu tự tạo",
            "params": {
                "brightness": max(-0.5, min(0.5, float(params.get("brightness", 0.0)))),
                "contrast": max(0.5, min(1.8, float(params.get("contrast", 1.0)))),
                "saturation": max(0.0, min(2.0, float(params.get("saturation", 1.0)))),
                "warmth": max(-0.3, min(0.3, float(params.get("warmth", 0.0)))),
                "vignette": max(0.0, min(1.0, float(params.get("vignette", 0.3)))),
                "blur": max(0.0, min(20.0, float(params.get("blur", 0.0)))),
                "grain": max(0, min(25, int(params.get("grain", 0)))),
                "dim": max(0.0, min(0.92, float(params.get("dim", 0.0)))),
            },
        }
        with _LOCK:
            store = _read_store()
            store["colorEffects"].append(item)
            _write_store(store)
        return item

    if kind == "motion":
        shape = str(params.get("shape", "disc"))
        if shape not in ("disc", "rain", "petal", "leaf", "star", "heart"):
            shape = "disc"
        direction = str(params.get("direction", "down"))
        if direction not in ("down", "up", "float"):
            direction = "down"
        color = str(params.get("color", "#FFFFFF")).strip()
        if not color.startswith("#") or len(color) not in (4, 7):
            color = "#FFFFFF"
        item = {
            "id": f"custom_motion_{uuid.uuid4().hex[:8]}",
            "kind": "motion",
            "isCustom": True,
            "label": clean_label,
            "description": clean_desc or "Hiệu ứng hạt tự tạo",
            "params": {
                "shape": shape,
                "color": color,
                "direction": direction,
                "speed": max(0.3, min(2.5, float(params.get("speed", 1.0)))),
                "size": max(0.4, min(2.2, float(params.get("size", 1.0)))),
                "wind": max(-1.0, min(1.0, float(params.get("wind", 0.0)))),
                "opacity": max(0.2, min(1.0, float(params.get("opacity", 0.8)))),
            },
        }
        with _LOCK:
            store = _read_store()
            store["motionEffects"].append(item)
            _write_store(store)
        return item

    raise ValueError("Loại hiệu ứng không hợp lệ (chỉ hỗ trợ 'color' hoặc 'motion').")


def delete_custom_effect(effect_id: str) -> bool:
    with _LOCK:
        store = _read_store()
        c_before = len(store["colorEffects"])
        m_before = len(store["motionEffects"])
        store["colorEffects"] = [x for x in store["colorEffects"] if x.get("id") != effect_id]
        store["motionEffects"] = [x for x in store["motionEffects"] if x.get("id") != effect_id]
        if len(store["colorEffects"]) == c_before and len(store["motionEffects"]) == m_before:
            return False
        _write_store(store)
        return True
