// Text files imported as strings (esbuild `loader: { ".css": "text", ".txt": "text" }`).
declare module "*.css" {
  const css: string;
  export default css;
}

/** Vendored scripts kept as .txt so nothing tries to run or lint them. */
declare module "*.txt" {
  const text: string;
  export default text;
}
