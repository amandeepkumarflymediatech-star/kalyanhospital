const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { parse } = require("node:url");
const next = require("next");

const UPLOADS_ROOT = path.resolve(process.cwd(), "public", "uploads");
const UPLOAD_MIME_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif",
};

function tryServeUpload(req, res, rawPath) {
  if ((req.method !== "GET" && req.method !== "HEAD") || !rawPath.startsWith("/uploads/")) {
    return false;
  }

  let relPath = rawPath.slice("/uploads/".length).replace(/\/+$/, "");
  try {
    relPath = decodeURIComponent(relPath);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return true;
  }

  const target = path.resolve(UPLOADS_ROOT, relPath);
  if (target !== UPLOADS_ROOT && !target.startsWith(`${UPLOADS_ROOT}${path.sep}`)) {
    res.writeHead(403);
    res.end("Forbidden");
    return true;
  }

  try {
    const stat = fs.statSync(target);
    if (!stat.isFile()) return false;

    const ext = path.extname(target).toLowerCase();
    const contentType = UPLOAD_MIME_TYPES[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    if (req.method === "HEAD") {
      res.end();
      return true;
    }
    fs.createReadStream(target).pipe(res);
    return true;
  } catch {
    return false;
  }
}

function getArg(flags, fallback) {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (flags.includes(args[i]) && args[i + 1]) {
      return args[i + 1];
    }
  }
  return fallback;
}

const port = Number(getArg(["-p", "--port"], process.env.PORT || "3000"));
const hostname = getArg(["-H", "--hostname"], process.env.HOSTNAME || "0.0.0.0");
const dev = process.argv.includes("--dev");

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

function isInvalidSpecialPath(rawPath) {
  if (!rawPath) return false;
  if (/\/\/+|\\/.test(rawPath)) return true;

  // Skip static/internal asset and API prefixes
  if (
    /^\/(?:_next|assets|uploads|chatbot|api|\.well-known|admin)(?:\/|$)/i.test(rawPath) ||
    /^\/(?:favicon\.ico|sw\.js|sitemap\.xml|robots\.txt|llms\.txt|llms\.text|submit-inquiry\.php)$/i.test(
      rawPath
    )
  ) {
    return false;
  }

  let decoded = rawPath;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return true;
  }

  if (/\/\/+|\\/.test(decoded)) return true;
  if (decoded === "/") return false;
  return !/^\/[a-zA-Z0-9/_-]+$/.test(decoded);
}

app.prepare().then(() => {
  const server = http.createServer((req, res) => {
    const rawUrl = req.url || "/";
    const [rawPath] = rawUrl.split("?");
    const headerOrig =
      req.headers["x-original-url"] ||
      req.headers["x-rewrite-url"] ||
      req.headers["x-forwarded-uri"] ||
      "";
    const origPath = String(headerOrig).split("?")[0];

    // Redirect malformed URLs containing consecutive slashes, backslashes,
    // or special characters to /404/ instead of normalizing to the homepage.
    if (isInvalidSpecialPath(rawPath) || isInvalidSpecialPath(origPath)) {
      res.writeHead(302, { Location: "/404/" });
      res.end();
      return;
    }

    // Serve runtime-uploaded files in public/uploads/ directly so Next.js
    // production mode does not 404 on files created after server startup.
    if (tryServeUpload(req, res, rawPath)) {
      return;
    }

    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
