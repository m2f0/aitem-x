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

const nextConfig: NextConfig = {
  distDir: chooseDistDir(),
  outputFileTracingRoot: path.join(__dirname),
  transpilePackages: ["three", "@react-three/fiber", "@react-three/drei"],
  async redirects() {
    return [{ source: "/favicon.ico", destination: "/icon.svg", permanent: false }];
  },
};

export default nextConfig;
