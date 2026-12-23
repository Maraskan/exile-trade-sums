"""Chromium DOM test runner (Edge WebView2 via pywebview) for PoE 2 Trade Totals."""

from __future__ import annotations

import json
import sys
import threading
import time
from pathlib import Path

import webview


def main() -> int:
    here = Path(__file__).resolve().parent
    html_name = sys.argv[1] if len(sys.argv) > 1 else "test_runner.html"
    html_path = here / html_name
    if not html_path.is_file():
        print(f"Missing {html_path}", file=sys.stderr)
        return 2

    holder: dict[str, str | None] = {"raw": None, "error": None}
    window = webview.create_window(
        "PoE2TT Test Runner",
        url=html_path.as_uri(),
        hidden=True,
        width=800,
        height=600,
    )

    def poll() -> None:
        deadline = time.time() + 15.0
        while time.time() < deadline:
            try:
                raw = window.evaluate_js(
                    "(() => { const el = document.getElementById('test-summary'); return el ? el.textContent : ''; })()"
                )
                if raw and raw.strip() not in ("", "{}"):
                    holder["raw"] = raw
                    break
            except Exception as exc:  # window not ready yet
                holder["error"] = str(exc)
            time.sleep(0.1)
        window.destroy()

    def on_started() -> None:
        threading.Thread(target=poll, daemon=True).start()

    webview.start(on_started, gui="edgechromium")

    if not holder["raw"]:
        print("Timed out waiting for #test-summary.", file=sys.stderr)
        if holder["error"]:
            print("Last error:", holder["error"], file=sys.stderr)
        return 2

    summary = json.loads(holder["raw"])
    if summary.get("timings"):
        print("Timings:", json.dumps(summary["timings"]))
    for item in summary["results"]:
        status = "PASS" if item["ok"] else "FAIL"
        line = f"[{status}] {item['name']}"
        if not item["ok"]:
            line += f" -> {item['error']}"
        print(line)

    print(f"\nTotal: {summary['passed']} passed, {summary['failed']} failed")
    return 0 if summary["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
