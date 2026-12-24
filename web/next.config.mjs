// The browser calls /backend, and Next.js passes it to the API
export default {
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${process.env.API_URL || 'http://api:4000'}/:path*` }];
  },
};
