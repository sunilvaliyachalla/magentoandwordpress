import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The shared packages ship TypeScript source, so Next compiles them.
  transpilePackages: ['@magentov2/shared-types', '@magentov2/shared-utils', '@magentov2/ui-kit'],
  poweredByHeader: false,
};

export default nextConfig;
