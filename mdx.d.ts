// TypeScript support for importing `.mdx` files directly, per the Next.js + @next/mdx +
// TypeScript setup guide (https://nextjs.org/docs/app/guides/mdx#typescript).
declare module "*.mdx" {
  import type { MDXProps } from "mdx/types";

  export default function MDXContent(props: MDXProps): React.JSX.Element;
}
