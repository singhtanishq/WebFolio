"""Independently backfill missing published covers using Workers AI and lossily encode WebP."""
from __future__ import annotations

import base64
import io
import json
from PIL import Image, ImageOps
from daily import api, summary

MAX_BYTES = 70_000
SIZE = (768, 432)
Image.MAX_IMAGE_PIXELS = 4_000_000

def encode_cover(raw: bytes) -> bytes:
    with Image.open(io.BytesIO(raw)) as source:
        source.load()
        image = ImageOps.fit(source.convert("RGB"), SIZE, Image.Resampling.LANCZOS)
    for quality in (85, 77, 69, 61, 53, 45, 35, 25, 15):
        out = io.BytesIO()
        image.save(out, format="WEBP", quality=quality, method=6)
        value = out.getvalue()
        if len(value) <= MAX_BYTES:
            with Image.open(io.BytesIO(value)) as check:
                if check.format != "WEBP" or check.size != SIZE:
                    raise ValueError("WebP validation failed")
                check.verify()
            return value
    raise ValueError("Cover cannot be compressed to the storage budget")

def run():
    # Each claim is rate-limited by D1. Failure never changes the publication schedule.
    stored = 0
    for _ in range(12):
        try:
            result = api("cover-generate", {})
            if result.get("recovered"):
                summary("Recovered existing object: " + result["slug"])
                continue
            if not result.get("image"):
                summary("Cover queue: " + result.get("reason", "no image"))
                break
            slug = result["slug"]
            encoded = encode_cover(base64.b64decode(result["image"], validate=True))
            saved = api("cover-save", {"slug": slug, "webp": base64.b64encode(encoded).decode("ascii")})
            if not saved.get("stored"):
                raise RuntimeError(saved.get("reason", "Cover upload not confirmed"))
            summary("Cover verified in R2: " + json.dumps(saved))
            stored += 1
        except Exception as error:
            # The claimed article becomes eligible after its retry delay.
            summary("::warning::Cover attempt deferred: " + str(error)[:250])
            # Report a failed job truthfully; the hourly schedule retries independently.
            raise
    summary(f"Cover objects stored this run: {stored}")

if __name__ == "__main__":
    run()
