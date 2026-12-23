// The browser calls /backend, and Next.js passes it to the API
export default {
  async rewrites() {
    return [{ source: '/backend/:path*', destination: 'http://api:4000/:path*' }];
  },
};
