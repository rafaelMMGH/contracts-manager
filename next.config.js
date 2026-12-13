/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      allowedOrigins: ['localhost:3001', '192.168.100.162:3001'],
    },
  },
  // The old in-app viewer; keeps saved links working.
  async redirects() {
    return [{ source: '/contracts/:id/pdf', destination: '/api/contracts/:id/pdf', permanent: false }]
  },
  // No other site can frame these pages to trick someone into clicking.
  async headers() {
    const headers = [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }]
    return ['/consent', '/login', '/connections'].map((source) => ({ source, headers }))
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        pathname: '/**',
      },
    ],
  },
}

module.exports = nextConfig
