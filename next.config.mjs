/** @type {import('next').NextConfig} */
const nextConfig = {
  // Workaround for environments where writing to `.next/trace` is blocked (EPERM).
  // Changing distDir moves the trace file location.
  distDir: "next-build",
};

export default nextConfig;


