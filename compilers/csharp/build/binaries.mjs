// Usage: node build/binaries.mjs INSTALL NOTICES FRESH_DIRECTORY
import { realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = resolve(import.meta.dirname, "..");
const host =
    process.env.TSONIC_HOST ??
    (process.env.TSONIC_WORKSPACE
        ? join(process.env.TSONIC_WORKSPACE, "compilers/shared")
        : join(source, "node_modules/@tsonic/host"));
const { nativeArchives } = await import(
    pathToFileURL(resolve(realpathSync(host), "../../tools/release/src/release.mjs"))
);
nativeArchives("csharp", source, process.argv.slice(2));
