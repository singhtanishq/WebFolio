"""Deploy public app/ assets to the existing tanishq-app Worker, without touching routes."""
import base64, hashlib, json, mimetypes, os, pathlib, urllib.request, urllib.error, uuid

ROOT = pathlib.Path(__file__).resolve().parent
API = "https://api.cloudflare.com/client/v4/accounts/68b5b71e563965f94a7f69041449057c"
SCRIPT = "/workers/scripts/tanishq-app"
PRIVATE = {"README.md", "wrangler.jsonc", "catalogue.test.mjs", "deploy.py", ".assetsignore"}
SKIP_DIRS = {"node_modules", "__pycache__"}
mimetypes.add_type("text/javascript", ".mjs")

def request(method, path, token, body=None, content_type="application/json"):
    req = urllib.request.Request(API + path, data=body, method=method,
        headers={"Authorization": "Bearer " + token, "Content-Type": content_type,
                 "User-Agent": "WebFolio-app-deploy/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            data = json.load(response)
    except urllib.error.HTTPError as exc:
        # Keep credentials and response payloads out of workflow logs.
        raise RuntimeError(f"Cloudflare {method} {path.split('?')[0]} returned {exc.code}") from None
    if not data.get("success"):
        codes = [e.get("code") for e in data.get("errors", [])]
        raise RuntimeError(f"Cloudflare request failed: {codes}")
    return data["result"]

def multipart(parts):
    boundary = "WebFolio-" + uuid.uuid4().hex
    chunks = []
    for name, mime, payload, filename in parts:
        disposition = f'Content-Disposition: form-data; name="{name}"'
        if filename:
            disposition += f'; filename="{filename}"'
        chunks.extend([f"--{boundary}\r\n{disposition}\r\nContent-Type: {mime}\r\n\r\n".encode(),
                       payload, b"\r\n"])
    chunks.append(f"--{boundary}--\r\n".encode())
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"

def collect():
    manifest, payloads = {}, {}
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file() or p.is_symlink():
            continue
        rel = p.relative_to(ROOT)
        if any(x.startswith(".") or x in SKIP_DIRS for x in rel.parts) or str(rel) in PRIVATE:
            continue
        raw = p.read_bytes()
        if len(raw) > 25 * 1024 * 1024:
            raise ValueError(f"Asset exceeds 25 MiB: {rel}")
        encoded = base64.b64encode(raw)
        digest = hashlib.sha256(encoded + p.suffix.lstrip(".").encode()).hexdigest()[:32]
        manifest["/" + rel.as_posix()] = {"hash": digest, "size": len(raw)}
        payloads[digest] = (mimetypes.guess_type(p.name)[0] or "application/octet-stream", encoded)
    if len(manifest) > 20000 or "/index.html" not in manifest or "/apps.json" not in manifest:
        raise ValueError("Invalid static asset directory or free-tier file count exceeded")
    return manifest, payloads

def main():
    token = os.environ["APP_HUB_DEPLOY_TOKEN"]
    manifest, payloads = collect()
    session = request("POST", SCRIPT + "/assets-upload-session", token,
                      json.dumps({"manifest": manifest}).encode())
    upload_token = session["jwt"]
    for bucket in session.get("buckets") or []:
        parts = [(h, payloads[h][0], payloads[h][1], h) for h in bucket]
        body, mime = multipart(parts)
        result = request("POST", "/workers/assets/upload?base64=true", upload_token, body, mime)
        if result.get("jwt"):
            upload_token = result["jwt"]
    config = {"compatibility_date": "2026-12-01", "assets": {
        "jwt": upload_token, "config": {"html_handling": "auto-trailing-slash", "not_found_handling": "404-page"}}}
    body, mime = multipart([("metadata", "application/json", json.dumps(config).encode(), None)])
    result = request("PUT", SCRIPT, token, body, mime)
    if result.get("has_modules") or not result.get("has_assets"):
        raise RuntimeError("Unexpected deployment type")
    print(f"Deployed {len(manifest)} static assets; deployment ID: {result.get('deployment_id')}")

if __name__ == "__main__":
    main()
