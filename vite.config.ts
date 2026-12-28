import { resolve } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const method = req.method ?? "GET";
  return new Request(`http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`, {
    method,
    headers,
    body: method === "GET" || method === "HEAD" ? undefined : Buffer.concat(chunks),
  });
}

async function sendResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

/** Serves the Vercel functions in /api during `npm run dev`. */
function localApi(mode: string): Plugin {
  return {
    name: "local-api",
    configureServer(server: ViteDevServer) {
      const env = { ...process.env, ...loadEnv(mode, process.cwd(), "") };
      server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0] ?? "";
        if (!path.startsWith("/api/")) return next();
        try {
          const request = await toRequest(req);
          if (path === "/api/cron/reminders") {
            const mod = await server.ssrLoadModule("/server/cron-api.ts");
            return sendResponse(res, await mod.handleRemindersRequest(request, env));
          }
          if (path === "/api/staff" || path.startsWith("/api/staff/")) {
            const mod = await server.ssrLoadModule("/server/staff-api.ts");
            return sendResponse(res, await mod.handleStaffRequest(request, { env }));
          }
          res.statusCode = 404;
          res.end();
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), localApi(mode)],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        osoblje: resolve(__dirname, "osoblje/index.html"),
      },
    },
  },
}));
