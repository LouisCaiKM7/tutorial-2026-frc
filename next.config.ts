import type { NextConfig } from "next";
import createMDX from "@next/mdx";

const nextConfig: NextConfig = {
  pageExtensions: ["ts", "tsx", "mdx"],
  // Do not statically export (`next export`) — ARCHITECTURE.md §9: the AI assistant
  // route handler needs a real Node server regardless.
};

const withMDX = createMDX({});

export default withMDX(nextConfig);
