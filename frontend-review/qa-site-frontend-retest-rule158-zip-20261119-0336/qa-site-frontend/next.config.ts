import type { NextConfig } from "next";

const backendOrigin = process.env.BACKEND_ORIGIN;

const nextConfig: NextConfig = {
  // 交互式答疑站以客户端状态与 mock 数据为主，关闭默认组件缓存，避免开发与构建时的缓存限制干扰骨架页。
  cacheComponents: false,
  transpilePackages: ["@uiw/react-md-editor", "@uiw/react-markdown-preview"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // 同域反代，让浏览器把 refresh Cookie（Path=/api/v1/auth）种在前端源上。
  async rewrites() {
    if (!backendOrigin) return [];
    return [{ source: "/api/v1/:path*", destination: `${backendOrigin}/api/v1/:path*` }];
  },
};

export default nextConfig;
