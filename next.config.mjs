/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Keep development compilation in memory on machines with limited disk space.
    turbopackFileSystemCacheForDev: false,
  },
  typescript: {
    ignoreBuildErrors: true,
  }
}

export default nextConfig
