from __future__ import annotations

import io
import json
import threading
import unicodedata
import uuid
import zipfile
from datetime import datetime
from typing import Dict, List
from xml.sax.saxutils import escape as xml_escape

from .presets import STORAGE_DIR


_HISTORY_FILE = STORAGE_DIR / "song_history.json"
_LOCK = threading.Lock()


def normalize_song_title(title: str) -> str:
    raw = unicodedata.normalize("NFD", str(title or ""))
    no_marks = "".join(ch for ch in raw if unicodedata.category(ch) != "Mn")
    no_marks = no_marks.replace("đ", "d").replace("Đ", "D").lower()
    return " ".join("".join(ch if ch.isalnum() else " " for ch in no_marks).split())


def _read_items() -> List[Dict]:
    if not _HISTORY_FILE.exists():
        return []
    try:
        data = json.loads(_HISTORY_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _write_items(items: List[Dict]) -> None:
    tmp = _HISTORY_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_HISTORY_FILE)


def list_history() -> List[Dict]:
    with _LOCK:
        items = _read_items()
    return items


def record_rendered_tracks(
    track_titles: List[str],
    output_filename: str,
    format_preset: str,
    resolution: str,
) -> List[Dict]:
    now = datetime.now()
    date_str = now.strftime("%d/%m/%Y")
    time_str = now.strftime("%H:%M:%S")
    iso_str = now.isoformat(timespec="seconds")
    fmt_label = "TikTok 9:16" if format_preset == "tiktok_9_16" else "YouTube 16:9"

    new_entries: List[Dict] = []
    for raw_title in track_titles:
        title = str(raw_title or "").strip() or "Không tiêu đề"
        new_entries.append(
            {
                "id": uuid.uuid4().hex[:10],
                "title": title,
                "normalizedTitle": normalize_song_title(title),
                "date": date_str,
                "time": time_str,
                "renderedAt": iso_str,
                "outputFileName": output_filename,
                "format": fmt_label,
                "resolution": resolution,
                "status": "Đã xuất MP4",
            }
        )

    if not new_entries:
        return []

    with _LOCK:
        items = _read_items()
        items = new_entries + items
        _write_items(items)
    return new_entries


def mark_output_sent_to_tiktok(output_filename: str) -> None:
    if not output_filename:
        return
    with _LOCK:
        items = _read_items()
        changed = False
        for item in items:
            if item.get("outputFileName") == output_filename:
                item["status"] = "Đã gửi TikTok Inbox"
                changed = True
        if changed:
            _write_items(items)


def delete_history_item(entry_id: str) -> bool:
    with _LOCK:
        items = _read_items()
        new_items = [it for it in items if it.get("id") != entry_id]
        if len(new_items) == len(items):
            return False
        _write_items(new_items)
        return True


def clear_history() -> None:
    with _LOCK:
        _write_items([])


def _col_letter(idx_1based: int) -> str:
    res = ""
    n = idx_1based
    while n > 0:
        n, rem = divmod(n - 1, 26)
        res = chr(65 + rem) + res
    return res


def build_history_xlsx_bytes() -> bytes:
    """
    Generates a genuine Microsoft Excel (.xlsx) workbook using pure Python stdlib
    (no openpyxl/pandas required), with full UTF-8 Vietnamese support, styled header,
    and properly sized columns.
    """
    items = list_history()
    headers = [
        "STT",
        "Tên bài hát",
        "Ngày làm",
        "Giờ làm",
        "File video xuất",
        "Khung hình",
        "Độ phân giải",
        "Trạng thái",
    ]
    col_widths = [7, 38, 14, 12, 34, 15, 14, 24]

    rows_xml: List[str] = []

    def _make_row(row_idx: int, values: List[str], style_idx: int = 0) -> str:
        cells = []
        for c_idx, val in enumerate(values, start=1):
            ref = f"{_col_letter(c_idx)}{row_idx}"
            if c_idx == 1 and row_idx > 1 and str(val).isdigit():
                cells.append(f'<c r="{ref}" s="{style_idx}"><v>{val}</v></c>')
            else:
                safe = xml_escape(str(val or ""))
                cells.append(f'<c r="{ref}" t="inlineStr" s="{style_idx}"><is><t>{safe}</t></is></c>')
        return f'<row r="{row_idx}">{"".join(cells)}</row>'

    rows_xml.append(_make_row(1, headers, style_idx=1))
    for i, item in enumerate(items, start=1):
        rows_xml.append(
            _make_row(
                i + 1,
                [
                    str(i),
                    item.get("title", ""),
                    item.get("date", ""),
                    item.get("time", ""),
                    item.get("outputFileName", ""),
                    item.get("format", ""),
                    item.get("resolution", ""),
                    item.get("status", "Đã xuất MP4"),
                ],
                style_idx=0,
            )
        )

    cols_xml = "".join(
        f'<col min="{idx}" max="{idx}" width="{w}" customWidth="1"/>'
        for idx, w in enumerate(col_widths, start=1)
    )

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        f"<cols>{cols_xml}</cols>"
        f'<sheetData>{"".join(rows_xml)}</sheetData>'
        "</worksheet>"
    )

    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="2">'
        '<font><sz val="11"/><name val="Calibri"/></font>'
        '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>'
        "</fonts>"
        '<fills count="3">'
        '<fill><patternFill patternType="none"/></fill>'
        '<fill><patternFill patternType="gray125"/></fill>'
        '<fill><patternFill patternType="solid"><fgColor rgb="FF1F2937"/><bgColor indexed="64"/></patternFill></fill>'
        "</fills>"
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
        '<cellXfs count="2">'
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
        '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
        "</cellXfs>"
        "</styleSheet>"
    )

    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="LichSuBaiHat" sheetId="1" r:id="rId1"/></sheets>'
        "</workbook>"
    )

    wb_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        "</Relationships>"
    )

    root_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
        "</Relationships>"
    )

    content_types_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        "</Types>"
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types_xml)
        zf.writestr("_rels/.rels", root_rels_xml)
        zf.writestr("xl/workbook.xml", workbook_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels_xml)
        zf.writestr("xl/styles.xml", styles_xml)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    return buf.getvalue()
