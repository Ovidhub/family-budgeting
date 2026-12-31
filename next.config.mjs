/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Node built-ins / native-ish drivers stay external to the server bundle.
    serverComponentsExternalPackages: ["node:sqlite", "pg"],
  },
};

export default nextConfig;
