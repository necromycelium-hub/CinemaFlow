import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  async headers() {
    return [{
      source: "/compra",
      headers: [
        {key: "Referrer-Policy", value: "no-referrer"},
        {key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"},
        {key: "X-Frame-Options", value: "DENY"},
      ],
    }];
  },
};

export default nextConfig;
