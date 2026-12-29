// Usage: node scripts/binaries.mjs INSTALL NOTICES FRESH_DIRECTORY
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = resolve(import.meta.dirname, "..");
const host = process.env.TSONIC_HOST ?? (process.env.TSONIC_WORKSPACE
    ? join(process.env.TSONIC_WORKSPACE, "tsonic") : join(source, "node_modules/@tsonic/host"));
const { nativeArchives } = await import(pathToFileURL(resolve(host, "launcher/release.mjs")));
nativeArchives("csharp", source, process.argv.slice(2));
