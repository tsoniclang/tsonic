// The text of `manifest.json`, field by field. It tells a caller what the output has and how it is built.
import { listed, quoted, texts } from "@command/output/json";
import { rowAt, rowCount } from "@platform/list";
import { MojoExport, MojoManifest, MojoType } from "../src/project/manifest";
import { PackageIdentity } from "../reader/describe";

// The reader gives the packages and the command supplies both versions.
export function manifestText(
    manifest: MojoManifest,
    program: string,
    mojo: string,
    packages: Slice<PackageIdentity>,
): string {
    let entries: string[] = [];
    for (let position: uint32 = 0; position < rowCount(manifest.exports); position += 1) {
        const row: borrow<MojoExport> = rowAt(manifest.exports, position);
        const flags = `"fails": ${row.fails ? "true" : "false"}, "waits": ${row.waits ? "true" : "false"}`;
        const source = `"root": ${quoted(row.root)}, "name": ${quoted(row.name)}`;
        entries.push(`{ ${source}, "module": ${quoted(row.module)}, "symbol": ${quoted(row.symbol)}, ${flags} }`);
    }
    let types: string[] = [];
    for (let position: uint32 = 0; position < rowCount(manifest.types); position += 1) {
        const row: borrow<MojoType> = rowAt(manifest.types, position);
        const site = row.origin;
        const origin = site === null ? "null" : quoted(site);
        const names = `"module": ${quoted(row.module)}, "name": ${quoted(row.name)}, "aliases": ${texts(row.aliases)}`;
        const shape = `"kind": ${quoted(row.kind)}, "parts": ${texts(row.parts)}, "origin": ${origin}`;
        types.push(`{ ${names}, ${shape}, "extended": ${row.extended ? "true" : "false"} }`);
    }
    let sources: string[] = [];
    for (const row of packages) {
        sources.push(
            `{ "name": ${quoted(row.name)}, "version": ${quoted(row.version)}, "content": ${quoted(row.content)} }`,
        );
    }
    const start = manifest.start ? quoted("start.mojo") : "null";
    return `{
  "target": "mojo",
  "program": ${quoted(program)},
  "mojo": ${quoted(mojo)},
  "start": ${start},
  "files": ${texts(manifest.files)},
  "exports": ${listed(entries)},
  "types": ${listed(types)},
  "packages": ${listed(sources)}
}
`;
}
