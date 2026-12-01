"""Sube el sitio a GitHub (maurogimenez2/phrasal-verbs) en un solo commit, por la API.

En esta máquina `git push` falla con "cannot spawn git: Permission denied", así que
se publica con la API de GitHub. Sube los archivos que git tiene registrados
(`git ls-files`) y borra del repo remoto los que ya no están.

Uso (desde la carpeta del sitio):
    "/c/Program Files/Python313/python.exe" tools/publicar.py "Mensaje del commit"
"""
import base64
import json
import subprocess
import sys
import urllib.error
import urllib.request

OWNER, REPO, BRANCH = "maurogimenez2", "phrasal-verbs", "main"
AUTHOR = {"name": "maurogimenez2", "email": "73255484+maurogimenez2@users.noreply.github.com"}
API = f"https://api.github.com/repos/{OWNER}/{REPO}"
TOKEN = subprocess.run(["gh", "auth", "token", "-u", OWNER], capture_output=True, text=True, check=True).stdout.strip()


def call(method, url, body=None, ok_404=False):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None)
    req.add_header("Authorization", f"Bearer {TOKEN}")
    req.add_header("Accept", "application/vnd.github+json")
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        if ok_404 and e.code in (404, 409):
            return None
        raise SystemExit(f"{method} {url} -> {e.code}: {e.read().decode()[:300]}")


def main():
    message = sys.argv[1] if len(sys.argv) > 1 else "Actualizar sitio"
    files = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout.split()

    ref = call("GET", f"{API}/git/ref/heads/{BRANCH}", ok_404=True)
    if ref is None:
        # repo vacío: la API de git no funciona hasta que exista un primer commit
        with open(files[0], "rb") as f:
            call("PUT", f"{API}/contents/{files[0]}", {
                "message": "Primer archivo", "branch": BRANCH, "content": base64.b64encode(f.read()).decode(),
                "committer": AUTHOR, "author": AUTHOR})
        ref = call("GET", f"{API}/git/ref/heads/{BRANCH}")

    parent = ref["object"]["sha"]
    base_tree = call("GET", f"{API}/git/commits/{parent}")["tree"]["sha"]
    remote = {t["path"] for t in call("GET", f"{API}/git/trees/{base_tree}?recursive=1")["tree"] if t["type"] == "blob"}

    tree = []
    for path in files:
        with open(path, "rb") as f:
            blob = call("POST", f"{API}/git/blobs", {"content": base64.b64encode(f.read()).decode(), "encoding": "base64"})
        tree.append({"path": path, "mode": "100644", "type": "blob", "sha": blob["sha"]})
    for path in remote - set(files):
        tree.append({"path": path, "mode": "100644", "type": "blob", "sha": None})

    new_tree = call("POST", f"{API}/git/trees", {"base_tree": base_tree, "tree": tree})["sha"]
    if new_tree == base_tree:
        print("Sin cambios: no hay nada para publicar.")
        return
    commit = call("POST", f"{API}/git/commits", {
        "message": message, "tree": new_tree, "parents": [parent], "author": AUTHOR, "committer": AUTHOR})["sha"]
    call("PATCH", f"{API}/git/refs/heads/{BRANCH}", {"sha": commit})
    print(f"Publicado: {commit[:7]} ({len(files)} archivos)")


if __name__ == "__main__":
    main()
