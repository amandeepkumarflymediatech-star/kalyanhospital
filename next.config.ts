import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  trailingSlash: true,
  skipMiddlewareUrlNormalize: true,
  serverExternalPackages: ["mysql2", "nodemailer"],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: "/submit-inquiry.php",
        destination: "/api/submit-inquiry",
      },
      {
        source: "/chatbot/chat-handler.php",
        destination: "/api/chatbot",
      },
    ];
  },
};

export default nextConfig;
