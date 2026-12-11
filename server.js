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

    // Return branded 404 page on URLs containing consecutive slashes (e.g. /////////)
    // or backslashes before Next.js normalizes/redirects them to the homepage.
    if (/\/\/+|\\/.test(rawPath) || /\/\/+|\\/.test(origPath)) {
      req.url = "/__not_found_404__/";
    }

    const parsedUrl = parse(req.url || "/", true);
    handle(req, res, parsedUrl);
  });

  server.listen(port, hostname, () => {
    console.log(`> Ready on http://${hostname}:${port}`);
  });
});
