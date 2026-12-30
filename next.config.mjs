/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // SQLite is a Node built-in; keep it external to the server bundle (Next 14 key).
    serverComponentsExternalPackages: ["node:sqlite"],
  },
};

export default nextConfig;
