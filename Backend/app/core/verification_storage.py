from __future__ import annotations

import hashlib
import os
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile


MAX_DOCUMENT_BYTES = 10 * 1024 * 1024
ALLOWED_DOCUMENTS = {
    "application/pdf": b"%PDF-",
    "image/jpeg": b"\xff\xd8\xff",
    "image/png": b"\x89PNG\r\n\x1a\n",
}
SAFE_FILENAME = re.compile(r"[^A-Za-z0-9._-]+")


def storage_directory() -> Path:
    configured = os.environ.get(
        "BOARDLY_VERIFICATION_STORAGE_DIR", "private_verification_documents"
    )
    directory = Path(configured).expanduser().resolve()
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    return directory


def _safe_filename(filename: str | None) -> str:
    name = Path(filename or "document").name
    name = SAFE_FILENAME.sub("_", name).strip(".")
    return (name or "document")[:255]


def save_document(upload: UploadFile) -> tuple[str, str, str, int, str]:
    content_type = (upload.content_type or "").lower()
    magic = ALLOWED_DOCUMENTS.get(content_type)
    if magic is None:
        raise HTTPException(status_code=422, detail="Only PDF, JPEG, and PNG documents are accepted.")

    storage_key = f"{uuid4().hex}.upload"
    destination = storage_directory() / storage_key
    digest = hashlib.sha256()
    total = 0
    first_chunk = b""
    try:
        with destination.open("xb") as target:
            while True:
                chunk = upload.file.read(1024 * 1024)
                if not chunk:
                    break
                if not first_chunk:
                    first_chunk = chunk[:16]
                total += len(chunk)
                if total > MAX_DOCUMENT_BYTES:
                    raise HTTPException(status_code=413, detail="Document exceeds the 10 MB limit.")
                digest.update(chunk)
                target.write(chunk)
        if not first_chunk.startswith(magic):
            raise HTTPException(status_code=422, detail="The document content does not match its file type.")
        os.chmod(destination, 0o600)
    except Exception:
        destination.unlink(missing_ok=True)
        raise

    return storage_key, _safe_filename(upload.filename), content_type, total, digest.hexdigest()


def document_path(storage_key: str) -> Path:
    if not re.fullmatch(r"[0-9a-f]{32}\.upload", storage_key):
        raise HTTPException(status_code=404, detail="Document not found.")
    path = storage_directory() / storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Document not found.")
    return path


def delete_document(storage_key: str) -> None:
    if not re.fullmatch(r"[0-9a-f]{32}\.upload", storage_key):
        raise HTTPException(status_code=404, detail="Document not found.")
    (storage_directory() / storage_key).unlink(missing_ok=True)
