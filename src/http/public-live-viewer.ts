/**
 * The public live viewer: what a signed-out visitor sees at `/artifacts/<id>`
 * while the artifact is public. It shows the current version full screen from
 * its own content host, asks `/artifacts/<id>/current` every 7 seconds while
 * the tab is visible, and swaps to a newer version when one appears. The page
 * holds no credential and reads nothing but that public endpoint.
 */

/** How often a visible viewer asks which version is current. */
export const publicViewerPollMilliseconds = 7_000;

const viewerScript = `(() => {
  const source = location.pathname.replace(/\\/+$/u, "") + "/current";
  const status = document.getElementById("status");
  let currentVersionId = null;
  let frame = null;
  let timer = 0;
  let stopped = false;
  const show = (contentUrl, name) => {
    const next = document.createElement("iframe");
    next.title = name;
    next.dataset.pending = "";
    next.src = contentUrl;
    next.addEventListener("load", () => {
      delete next.dataset.pending;
      const previous = frame;
      frame = next;
      if (previous !== null) setTimeout(() => previous.remove(), 200);
    }, {once: true});
    document.body.append(next);
  };
  const stop = (message) => {
    stopped = true;
    clearInterval(timer);
    status.textContent = message;
    status.hidden = false;
  };
  const check = async () => {
    if (stopped) return;
    try {
      const response = await fetch(source, {cache: "no-store", credentials: "omit"});
      if (response.status === 404) {
        stop("This artifact is no longer public.");
        return;
      }
      if (!response.ok) return;
      const body = await response.json();
      if (typeof body.versionId !== "string" || typeof body.contentUrl !== "string") return;
      const name = typeof body.name === "string" ? body.name : "Artifact";
      document.title = name;
      if (body.versionId === currentVersionId) return;
      currentVersionId = body.versionId;
      show(body.contentUrl, name);
    } catch {
      // A failed check keeps the page on screen; the next one tries again.
    }
  };
  const schedule = () => {
    clearInterval(timer);
    if (stopped || document.hidden) return;
    timer = setInterval(() => void check(), ${publicViewerPollMilliseconds});
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearInterval(timer);
      return;
    }
    void check().then(schedule);
  });
  void check().then(schedule);
})();`;

const viewerHtml = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Artifact</title>
<style>
html, body { margin: 0; height: 100%; background: #fff; }
iframe { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; background: #fff; transition: opacity 160ms ease; }
iframe[data-pending] { opacity: 0; pointer-events: none; }
#status { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); margin: 0; padding: 8px 12px; border-radius: 8px; background: #1c1c21; color: #fff; font: 13px/1.4 system-ui, sans-serif; z-index: 1; }
#status[hidden] { display: none; }
@media (prefers-reduced-motion: reduce) { iframe { transition: none; } }
</style>
</head>
<body>
<p id="status" role="status" hidden></p>
<script>${viewerScript}</script>
</body>
</html>
`;

let scriptHash: Promise<string> | undefined;

function viewerScriptHash(): Promise<string> {
  scriptHash ??= crypto.subtle
    .digest("SHA-256", new TextEncoder().encode(viewerScript))
    .then((digest) => btoa(String.fromCharCode(...new Uint8Array(digest))));
  return scriptHash;
}

/** Build the viewer response for one public artifact. */
export async function publicLiveViewerResponse(
  contentDomain: string,
  method: "GET" | "HEAD",
): Promise<Response> {
  const contentSources = `http://*.${contentDomain}:* https://*.${contentDomain}`;
  const policy = [
    "default-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    `script-src 'sha256-${await viewerScriptHash()}'`,
    "style-src 'unsafe-inline'",
    "connect-src 'self'",
    `frame-src ${contentSources}`,
  ].join("; ");
  return new Response(method === "HEAD" ? null : viewerHtml, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Security-Policy": policy,
      "Content-Type": "text/html; charset=utf-8",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
    status: 200,
  });
}
