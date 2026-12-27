/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  // O painel é uma página à parte (public/painel-administrativo), fora do layout do site: sem GTM nem Google Ads.
  async rewrites() {
    return [{ source: '/painel-administrativo', destination: '/painel-administrativo/index.html' }];
  },
  async headers() {
    return [
      {
        source: '/painel-administrativo/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
