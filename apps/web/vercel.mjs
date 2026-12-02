const value = process.env.CIVICFIX_API_ORIGIN?.trim();
const api = URL.canParse(value) ? new URL(value) : null;

if (!api || api.protocol !== 'https:' || api.href !== `${api.origin}/`) {
  throw new Error('Set CIVICFIX_API_ORIGIN to the HTTPS origin of the CivicFix API, for example https://civicfix-api.vercel.app.');
}

export const config = {
  framework: 'vite',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api', destination: `${api.origin}/api` },
    { source: '/api/:path*', destination: `${api.origin}/api/:path*` },
    { source: '/(.*)', destination: '/index.html' }
  ]
};
