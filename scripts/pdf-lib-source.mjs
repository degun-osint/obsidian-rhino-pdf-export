// pdf-lib compiled from its TypeScript sources, not from its npm build.
//
// The published `es/` and `cjs/` builds target ES5 through tslib: the bundle
// then carries `__awaiter`, `__generator` and `__spreadArray`, which the review
// of Obsidian's community plugins flags. The package also ships `src/`, whose
// modules import each other as `src/...` (its tsconfig `baseUrl`): this plugin
// resolves those paths, and esbuild compiles the sources to our own target.
//
// It depends on the layout of pdf-lib 1.17.1 (pinned exactly in package.json):
// a missing `src/index.ts` fails the build instead of falling back to `es/`.

import { existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../node_modules/pdf-lib");
const entry = path.join(root, "src/index.ts");

export const pdfLibSource = {
  name: "pdf-lib-source",
  setup(build) {
    build.onResolve({ filter: /^pdf-lib$/ }, () => {
      if (!existsSync(entry)) {
        return { errors: [{ text: `pdf-lib sources not found at ${entry} (expected pdf-lib 1.17.1)` }] };
      }
      return { path: entry };
    });
    build.onResolve({ filter: /^src\// }, (args) => {
      if (!args.importer.startsWith(root + path.sep + "src" + path.sep)) return undefined;
      return build.resolve("./" + args.path, { resolveDir: root, kind: args.kind });
    });
  },
};
