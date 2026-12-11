const http = require("node:http");
const { parse } = require("node:url");
const next = require("next");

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

    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
