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
