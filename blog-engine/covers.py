"""Independently backfill missing published covers using Workers AI and lossily encode WebP."""
from __future__ import annotations

import base64
import io
import json
from PIL import Image, ImageOps
from daily import api, summary, retry_api, verify_releases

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
    failures = 0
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
            failures = 0
        except Exception as error:
            # The claimed article becomes eligible after its retry delay.
            summary("::warning::Cover attempt deferred: " + str(error)[:250])
            # A malformed individual image must not block the remaining queue.
            # Stop after two consecutive failures (possible provider outage).
            failures += 1
            if failures >= 2:
                break
    summary(f"Cover objects stored this run: {stored}")
    # Only due slots can release; recover again after covers become available.
    summary("Post-cover recovery " + json.dumps(retry_api("recover", {})))
    state = retry_api("status", {})
    summary("Publish-ready: " + str(state.get("coverReady", 0)) +
            "; covered evergreen: " + str(state.get("evergreenCovered", 0)))
    report = retry_api("production", {})
    verify_releases(report["recent"])
    # An empty cover queue with a depleted editorial reserve is not a cover
    # generator failure. Surface the shortage without hiding real image errors.
    if failures:
        raise RuntimeError("One or more cover generation attempts failed; see warnings above")
    if state.get("coverReady", 0) < 3:
        summary("::warning::Covered editorial reserve below one day: " + str(state.get("coverReady", 0)) + " approved articles. No eligible missing covers; discovery must replenish the queue.")

if __name__ == "__main__":
    run()
