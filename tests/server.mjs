import { createServer } from "vite";
process.env.VITE_API = "http://127.0.0.1:5178";
process.env.VITE_SITE_KEY = "test";
const server = await createServer({
  server: { host: "127.0.0.1", port: 5178, strictPort: true },
});
const { setup } = await server.ssrLoadModule("/tests/db.ts");
const { default: worker } = await server.ssrLoadModule("/backend/src/index.ts");
const { env } = await setup();
const real = globalThis.fetch;
globalThis.fetch = (url, init) =>
  url === "https://challenges.cloudflare.com/turnstile/v0/siteverify"
    ? Promise.resolve(
        Response.json({
          success: init.body.get("response") === "synthetic",
          hostname: "127.0.0.1",
          action: "register",
        }),
      )
    : real(url, init);
server.middlewares.stack.unshift({
  route: "/api",
  handle: async (req, res) => {
    const parts = [];
    for await (const chunk of req) parts.push(chunk);
    const result = await worker.fetch(
      new Request(process.env.VITE_API + "/api" + req.url, {
        method: req.method,
        headers: req.headers,
        ...(parts.length ? { body: Buffer.concat(parts) } : {}),
      }),
      env,
    );
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(await result.text());
  },
});
await server.listen();
