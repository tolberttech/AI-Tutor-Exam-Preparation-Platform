import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  { ignores: ["src/generated/**", ".next/**", "node_modules/**", "public/sw.js", "next-env.d.ts"] },
  ...next,
  ...ts,
];
export default config;
