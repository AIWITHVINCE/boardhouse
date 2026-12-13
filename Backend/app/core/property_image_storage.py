from __future__ import annotations

import io
import os
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError


MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 20_000_000
SUPPORTED_IMAGE_FORMATS = {"JPEG", "PNG", "WEBP"}
MAX_IMAGE_DIMENSION = 8_000


def storage_directory() -> Path:
    configured = os.environ.get("BOARDLY_PROPERTY_MEDIA_DIR", "private_property_media")
    directory = Path(configured).expanduser().resolve()
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    return directory


def save_property_image(upload: UploadFile) -> str:
    content_type = (upload.content_type or "").lower()
    if content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=422, detail="Choose a JPEG, PNG, or WebP image.")

    source = upload.file.read(MAX_IMAGE_BYTES + 1)
    if len(source) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Images must be 5 MB or smaller.")
    if not source:
        raise HTTPException(status_code=422, detail="Choose an image to continue.")

    try:
        with Image.open(io.BytesIO(source)) as probe:
            if probe.format not in SUPPORTED_IMAGE_FORMATS:
                raise HTTPException(status_code=422, detail="Choose a JPEG, PNG, or WebP image.")
            expected_content_type = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}[probe.format]
            if content_type != expected_content_type:
                raise HTTPException(status_code=422, detail="The image content does not match its file type.")
            if probe.width * probe.height > MAX_IMAGE_PIXELS or max(probe.size) > MAX_IMAGE_DIMENSION:
                raise HTTPException(status_code=422, detail="Image dimensions are too large.")
            if getattr(probe, "n_frames", 1) != 1:
                raise HTTPException(status_code=422, detail="Animated images are not supported.")
            probe.verify()
        with Image.open(io.BytesIO(source)) as original:
            image = ImageOps.exif_transpose(original)
            image.load()
            normalized = image.convert("RGB")
            output = io.BytesIO()
            normalized.save(output, format="JPEG", quality=86, optimize=True)
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
        raise HTTPException(status_code=422, detail="The selected file is not a valid image.") from error

    storage_key = f"{uuid4().hex}.jpg"
    destination = storage_directory() / storage_key
    try:
        with destination.open("xb") as target:
            target.write(output.getvalue())
        os.chmod(destination, 0o600)
    except Exception:
        destination.unlink(missing_ok=True)
        raise
    return storage_key


def image_path(storage_key: str | None) -> Path:
    if not storage_key or not re.fullmatch(r"[0-9a-f]{32}\.jpg", storage_key):
        raise HTTPException(status_code=404, detail="Image not found.")
    path = storage_directory() / storage_key
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Image not found.")
    return path


def delete_property_image(storage_key: str | None) -> None:
    if storage_key and re.fullmatch(r"[0-9a-f]{32}\.jpg", storage_key):
        (storage_directory() / storage_key).unlink(missing_ok=True)
