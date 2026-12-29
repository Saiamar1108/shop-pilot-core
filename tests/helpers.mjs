import { createServer as createHttpServer } from "node:http";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";

export const rootDir = fileURLToPath(new URL("..", import.meta.url));

// Loads the app's own TypeScript modules, talking to the given API.
export async function loadApp(apiUrl) {
  process.env.VITE_API_BASE_URL = apiUrl;
  const vite = await createViteServer({
    root: rootDir,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    resolve: { tsconfigPaths: true },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true },
  });
  return { load: (file) => vite.ssrLoadModule(file), close: () => vite.close() };
}

export async function startStubApi(handler) {
  const server = createHttpServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const { status = 200, data } = await handler(req, raw ? JSON.parse(raw) : {});
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ success: status < 400, data }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
