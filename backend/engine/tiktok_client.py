from __future__ import annotations

import base64
import hashlib
import json
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .presets import OUTPUTS_DIR, STORAGE_DIR
from .song_history import mark_output_sent_to_tiktok


TIKTOK_AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/"
TIKTOK_TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/"
TIKTOK_USER_INFO_URL = "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name"
TIKTOK_INBOX_INIT_URL = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"
TIKTOK_STATUS_FETCH_URL = "https://open.tiktokapis.com/v2/post/publish/status/fetch/"

_AUTH_FILE = STORAGE_DIR / "tiktok_auth.json"
_LOCK = threading.Lock()
_PENDING_PKCE: Dict[str, Dict[str, str]] = {}

CHUNK_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB (within TikTok 5MB..64MB rule)


@dataclass
class TikTokUploadJob:
    upload_id: str
    file_name: str
    status: str = "queued"  # queued | uploading | processing | completed | failed
    percent: float = 0.0
    message: str = "Đang chuẩn bị gửi lên TikTok..."
    publish_id: Optional[str] = None
    tiktok_status: Optional[str] = None
    error: Optional[str] = None

    def to_dict(self) -> Dict:
        return {
            "uploadId": self.upload_id,
            "fileName": self.file_name,
            "status": self.status,
            "percent": round(self.percent, 1),
            "message": self.message,
            "publishId": self.publish_id,
            "tiktokStatus": self.tiktok_status,
            "error": self.error,
        }


def _read_store() -> Dict:
    if not _AUTH_FILE.exists():
        return {}
    try:
        return json.loads(_AUTH_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _write_store(data: Dict) -> None:
    tmp = _AUTH_FILE.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(_AUTH_FILE)


def list_output_videos() -> List[Dict]:
    items = []
    if OUTPUTS_DIR.exists():
        for p in sorted(OUTPUTS_DIR.glob("*.mp4"), key=lambda x: x.stat().st_mtime, reverse=True):
            st = p.stat()
            items.append(
                {
                    "fileName": p.name,
                    "sizeMB": round(st.st_size / (1024 * 1024), 2),
                    "mtime": int(st.st_mtime),
                }
            )
    return items


def get_public_status() -> Dict:
    with _LOCK:
        d = _read_store()
    now = time.time()
    access_token = d.get("access_token") or ""
    refresh_token = d.get("refresh_token") or ""
    expires_at = float(d.get("expires_at") or 0)
    connected = bool(access_token and (expires_at > now - 60 or refresh_token))
    return {
        "configured": bool(d.get("client_key") and d.get("client_secret")),
        "clientKey": d.get("client_key") or "",
        "hasSecret": bool(d.get("client_secret")),
        "redirectUri": d.get("redirect_uri") or "",
        "connected": connected,
        "openId": d.get("open_id") or "",
        "displayName": d.get("display_name") or "",
        "scopes": d.get("scope") or "",
        "expiresAt": int(expires_at) if expires_at else None,
        "outputs": list_output_videos(),
    }


def save_config(client_key: str, client_secret: str, redirect_uri: str) -> Dict:
    with _LOCK:
        d = _read_store()
        if client_key.strip():
            d["client_key"] = client_key.strip()
        if client_secret.strip():
            d["client_secret"] = client_secret.strip()
        if redirect_uri.strip():
            d["redirect_uri"] = redirect_uri.strip()
        _write_store(d)
    return get_public_status()


def disconnect() -> Dict:
    with _LOCK:
        d = _read_store()
        for k in ("access_token", "refresh_token", "expires_at", "refresh_expires_at", "open_id", "display_name", "scope"):
            d.pop(k, None)
        _write_store(d)
    return get_public_status()


def create_auth_url(redirect_uri_override: Optional[str] = None) -> Tuple[str, str]:
    with _LOCK:
        d = _read_store()
        client_key = (d.get("client_key") or "").strip()
        redirect_uri = (redirect_uri_override or d.get("redirect_uri") or "").strip()
        if not client_key:
            raise ValueError("Chưa nhập Client Key của ứng dụng TikTok Developer.")
        if not redirect_uri:
            raise ValueError("Chưa nhập Redirect URI.")
        if redirect_uri_override and redirect_uri_override.strip() != d.get("redirect_uri"):
            d["redirect_uri"] = redirect_uri
            _write_store(d)

        code_verifier = secrets.token_urlsafe(64)[:96]
        digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
        code_challenge = base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")
        state = secrets.token_urlsafe(24)

        _PENDING_PKCE[state] = {
            "code_verifier": code_verifier,
            "redirect_uri": redirect_uri,
            "created_at": str(time.time()),
        }
        # Keep map small
        if len(_PENDING_PKCE) > 20:
            oldest = sorted(_PENDING_PKCE.items(), key=lambda kv: float(kv[1]["created_at"]))[0][0]
            _PENDING_PKCE.pop(oldest, None)

    params = {
        "client_key": client_key,
        "response_type": "code",
        "scope": "video.upload,user.info.basic",
        "redirect_uri": redirect_uri,
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    }
    return f"{TIKTOK_AUTH_URL}?{urllib.parse.urlencode(params)}", state


def _http_json(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    body: Optional[bytes] = None,
    timeout: int = 30,
) -> Tuple[int, Dict]:
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return resp.status, json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8", errors="replace")
        try:
            data = json.loads(raw) if raw.strip() else {}
        except Exception:
            data = {"raw": raw}
        return exc.code, data


def _fetch_display_name(access_token: str) -> str:
    try:
        status, data = _http_json(
            TIKTOK_USER_INFO_URL,
            method="GET",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=15,
        )
        if status == 200:
            user = (data.get("data") or {}).get("user") or {}
            return str(user.get("display_name") or "")
    except Exception:
        pass
    return ""


def exchange_code(raw_code_or_url: str, state: Optional[str] = None) -> Dict:
    code = raw_code_or_url.strip()
    parsed_state = (state or "").strip()

    # Allow pasting full callback URL like https://.../?code=xxx&state=yyy
    if "code=" in code:
        parsed = urllib.parse.urlparse(code)
        qs = urllib.parse.parse_qs(parsed.query)
        if qs.get("code"):
            code = qs["code"][0]
        if not parsed_state and qs.get("state"):
            parsed_state = qs["state"][0]

    code = urllib.parse.unquote(code)
    if not code:
        raise ValueError("Không tìm thấy mã xác thực (code) hợp lệ.")

    with _LOCK:
        d = _read_store()
        client_key = (d.get("client_key") or "").strip()
        client_secret = (d.get("client_secret") or "").strip()
        redirect_uri = (d.get("redirect_uri") or "").strip()

        pkce = _PENDING_PKCE.pop(parsed_state, None) if parsed_state else None
        if not pkce and _PENDING_PKCE:
            # Fallback to most recent PKCE session if user pasted raw code without state
            latest_key = sorted(_PENDING_PKCE.items(), key=lambda kv: float(kv[1]["created_at"]))[-1][0]
            pkce = _PENDING_PKCE.pop(latest_key, None)

    if not client_key or not client_secret:
        raise ValueError("Thiếu Client Key hoặc Client Secret.")

    form = {
        "client_key": client_key,
        "client_secret": client_secret,
        "code": code,
        "grant_type": "authorization_code",
        "redirect_uri": (pkce or {}).get("redirect_uri") or redirect_uri,
    }
    if pkce and pkce.get("code_verifier"):
        form["code_verifier"] = pkce["code_verifier"]

    status, resp = _http_json(
        TIKTOK_TOKEN_URL,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        body=urllib.parse.urlencode(form).encode("utf-8"),
        timeout=30,
    )

    if status != 200 or not resp.get("access_token"):
        err_msg = resp.get("error_description") or resp.get("message") or resp.get("error") or str(resp)
        raise RuntimeError(f"TikTok từ chối đổi token (HTTP {status}): {err_msg}")

    access_token = resp["access_token"]
    display_name = _fetch_display_name(access_token)
    now = time.time()

    with _LOCK:
        d = _read_store()
        d["access_token"] = access_token
        d["refresh_token"] = resp.get("refresh_token") or d.get("refresh_token") or ""
        d["expires_at"] = now + float(resp.get("expires_in") or 86400)
        if resp.get("refresh_expires_in"):
            d["refresh_expires_at"] = now + float(resp["refresh_expires_in"])
        d["open_id"] = resp.get("open_id") or ""
        d["scope"] = resp.get("scope") or ""
        if display_name:
            d["display_name"] = display_name
        _write_store(d)

    return get_public_status()


def _ensure_valid_access_token() -> str:
    with _LOCK:
        d = _read_store()
        access_token = d.get("access_token") or ""
        refresh_token = d.get("refresh_token") or ""
        expires_at = float(d.get("expires_at") or 0)
        client_key = d.get("client_key") or ""
        client_secret = d.get("client_secret") or ""

    if not access_token:
        raise RuntimeError("Chưa kết nối tài khoản TikTok. Hãy bấm Kết nối trước.")

    if expires_at > time.time() + 180:
        return access_token

    if not refresh_token or not client_key or not client_secret:
        raise RuntimeError("Token TikTok đã hết hạn. Hãy kết nối lại tài khoản TikTok.")

    form = {
        "client_key": client_key,
        "client_secret": client_secret,
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
    }
    status, resp = _http_json(
        TIKTOK_TOKEN_URL,
        method="POST",
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        body=urllib.parse.urlencode(form).encode("utf-8"),
        timeout=30,
    )
    if status != 200 or not resp.get("access_token"):
        err_msg = resp.get("error_description") or resp.get("error") or str(resp)
        raise RuntimeError(f"Không làm mới được token TikTok: {err_msg}")

    now = time.time()
    new_token = resp["access_token"]
    with _LOCK:
        d = _read_store()
        d["access_token"] = new_token
        if resp.get("refresh_token"):
            d["refresh_token"] = resp["refresh_token"]
        d["expires_at"] = now + float(resp.get("expires_in") or 86400)
        _write_store(d)
    return new_token


def compute_tiktok_chunks(video_size: int) -> Tuple[int, int]:
    """
    TikTok FILE_UPLOAD chunking rules:
    - Files <= 10 MB (including < 5 MB): 1 chunk, chunk_size = video_size.
    - Larger files: chunk_size = 10 MB, total_chunk_count = floor(video_size / chunk_size)
      so the final chunk absorbs the trailing remainder (< 20 MB, well within 128 MB max).
    """
    if video_size <= CHUNK_SIZE_BYTES:
        return video_size, 1
    total_chunks = max(1, video_size // CHUNK_SIZE_BYTES)
    return CHUNK_SIZE_BYTES, total_chunks


def run_inbox_upload_job(job: TikTokUploadJob, video_path: Path) -> None:
    try:
        job.status = "uploading"
        job.percent = 3.0
        job.message = "Đang kiểm tra token TikTok..."

        access_token = _ensure_valid_access_token()
        if not video_path.exists():
            raise FileNotFoundError(f"Không tìm thấy video: {video_path.name}")

        video_size = video_path.stat().st_size
        if video_size <= 0:
            raise ValueError("File video rỗng (0 bytes).")

        chunk_size, total_chunks = compute_tiktok_chunks(video_size)

        job.percent = 8.0
        job.message = "Đang khởi tạo phiên gửi TikTok Inbox..."
        init_body = json.dumps(
            {
                "source_info": {
                    "source": "FILE_UPLOAD",
                    "video_size": video_size,
                    "chunk_size": chunk_size,
                    "total_chunk_count": total_chunks,
                }
            }
        ).encode("utf-8")

        status, init_resp = _http_json(
            TIKTOK_INBOX_INIT_URL,
            method="POST",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json; charset=UTF-8",
            },
            body=init_body,
            timeout=30,
        )
        err_obj = init_resp.get("error") or {}
        err_code = err_obj.get("code")
        if status != 200 or (err_code and err_code != "ok"):
            err_msg = err_obj.get("message") or str(init_resp)
            raise RuntimeError(f"TikTok init thất bại ({err_code or status}): {err_msg}")

        data = init_resp.get("data") or {}
        upload_url = data.get("upload_url")
        publish_id = data.get("publish_id")
        if not upload_url or not publish_id:
            raise RuntimeError(f"TikTok không trả về upload_url: {init_resp}")

        job.publish_id = publish_id

        # Stream chunks via PUT
        with video_path.open("rb") as f:
            for idx in range(total_chunks):
                start = idx * chunk_size
                end = (video_size - 1) if idx == total_chunks - 1 else (start + chunk_size - 1)
                length = end - start + 1
                f.seek(start)
                chunk_bytes = f.read(length)

                job.message = f"Đang tải lên TikTok ({idx + 1}/{total_chunks})..."
                req = urllib.request.Request(
                    upload_url,
                    data=chunk_bytes,
                    method="PUT",
                    headers={
                        "Content-Type": "video/mp4",
                        "Content-Length": str(len(chunk_bytes)),
                        "Content-Range": f"bytes {start}-{end}/{video_size}",
                    },
                )
                try:
                    with urllib.request.urlopen(req, timeout=180) as put_resp:
                        if put_resp.status not in (200, 201, 206):
                            raise RuntimeError(f"Upload chunk {idx + 1} trả HTTP {put_resp.status}")
                except urllib.error.HTTPError as exc:
                    body_txt = exc.read().decode("utf-8", errors="replace")
                    raise RuntimeError(f"Lỗi tải chunk {idx + 1} (HTTP {exc.code}): {body_txt[:200]}")

                job.percent = 12.0 + ((idx + 1) / total_chunks) * 76.0

        # Poll TikTok publish status briefly (up to ~30s)
        job.status = "processing"
        job.percent = 90.0
        job.message = "TikTok đang xử lý video vào Hộp thư đến..."

        final_tk_status = "PROCESSING_UPLOAD"
        for attempt in range(15):
            time.sleep(2.0)
            st_code, st_resp = _http_json(
                TIKTOK_STATUS_FETCH_URL,
                method="POST",
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json; charset=UTF-8",
                },
                body=json.dumps({"publish_id": publish_id}).encode("utf-8"),
                timeout=20,
            )
            if st_code == 200:
                st_data = st_resp.get("data") or {}
                tk_status = str(st_data.get("status") or "")
                if tk_status:
                    final_tk_status = tk_status
                    job.tiktok_status = tk_status
                if tk_status in ("SEND_TO_USER_INBOX", "PUBLISH_COMPLETE"):
                    break
                if tk_status == "FAILED":
                    fail_reason = st_data.get("fail_reason") or "TikTok từ chối video."
                    raise RuntimeError(f"TikTok xử lý thất bại: {fail_reason}")
            job.percent = min(98.0, 90.0 + attempt * 0.5)

        job.status = "completed"
        job.percent = 100.0
        job.tiktok_status = final_tk_status
        try:
            mark_output_sent_to_tiktok(video_path.name)
        except Exception:
            pass
        if final_tk_status in ("SEND_TO_USER_INBOX", "PUBLISH_COMPLETE"):
            job.message = "Đã gửi vào Hộp thư đến (Inbox) TikTok! Mở app TikTok trên điện thoại → Hộp thư để đăng."
        else:
            job.message = f"Đã tải xong lên TikTok (trạng thái: {final_tk_status}). Chờ 1–2 phút sẽ hiện trong Hộp thư đến TikTok."

    except Exception as exc:
        job.status = "failed"
        job.error = str(exc)
        job.message = f"Lỗi gửi TikTok: {exc}"
