import type { NextConfig } from "next";
import path from "path";
import fs from "fs";

function chooseDistDir(): string | undefined {
  try {
    const dotNext = path.resolve(__dirname, ".next");
    if (!fs.existsSync(dotNext)) return undefined;
    fs.accessSync(dotNext, fs.constants.W_OK);
    return undefined;
  } catch {
    return ".next-dev";
  }
}

const isDocker = process.env.DOCKER_BUILD === "1" || process.env.DOCKER === "1";
const AGENT_API = process.env.AGENT_API_URL || "http://agent-api:3001";
const MEMORY_API = process.env.MEMORY_API_URL || "http://memory-api:3002";

const nextConfig: NextConfig = {
  output: process.env.DOCKER_BUILD === "1" ? "standalone" : undefined,
  distDir: chooseDistDir(),
  outputFileTracingRoot: path.join(__dirname),
  transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"],
  async redirects() {
    return [{ source: "/favicon.ico", destination: "/icon.svg", permanent: false }];
  },
  async rewrites() {
    if (!isDocker) return [];
    return [
      { source: "/api/agents/command", destination: `${AGENT_API}/api/agents/command` },
      { source: "/api/agents/menus", destination: `${AGENT_API}/api/agents/menus` },
      { source: "/api/agents", destination: `${AGENT_API}/api/agents` },
      { source: "/api/acp/:path*", destination: `${AGENT_API}/api/acp/:path*` },
      { source: "/api/bridge", destination: `${AGENT_API}/api/bridge` },
      { source: "/api/terminal/:path*", destination: `${AGENT_API}/api/terminal/:path*` },
      { source: "/api/version/:path*", destination: `${AGENT_API}/api/version/:path*` },
      { source: "/api/memory/:path*", destination: `${MEMORY_API}/api/memory/:path*` },
      { source: "/api/session/:path*", destination: `${MEMORY_API}/api/session/:path*` },
      { source: "/api/sprint/:path*", destination: `${MEMORY_API}/api/sprint/:path*` },
      { source: "/api/config", destination: `${MEMORY_API}/api/config` },
      { source: "/api/workflows", destination: `${MEMORY_API}/api/workflows` },
      { source: "/api/rooms/:path*", destination: `${MEMORY_API}/api/rooms/:path*` },
      { source: "/api/files/:path*", destination: `${MEMORY_API}/api/files/:path*` },
    ];
  },
};

export default nextConfig;
