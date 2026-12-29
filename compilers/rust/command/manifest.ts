// Rust fields only. The shared command owns JSON escaping and array formatting.
import { listed, quoted, texts } from "@command/output/json";
import { rowAt, rowCount } from "@platform/list";
import { edition, pinned } from "../reader/cargo";
import { version } from "../reader/tool";
import { Crate } from "../reader/links";
import { RustManifest } from "../src/project/manifest";

export function manifestText(manifest: RustManifest, program: string, crates: Crate[]): string {
    let packages: string[] = [];
    for (const crate of crates) {
        packages.push(
            `{ "name": ${quoted(crate.name)}, "version": ${quoted(crate.version)}, "checksum": ${quoted(crate.checksum)} }`,
        );
    }
    let types: string[] = [];
    for (let i: uint32 = 0; i < rowCount(manifest.types); i += 1) {
        const row = rowAt(manifest.types, i);
        types.push(
            `{ "name": ${quoted(row.name)}, "kind": ${quoted(row.category)}, "parts": ${texts(row.parts)}, "origin": ${quoted(row.origin)}, "aliases": ${texts(row.aliases)}, "nativeOwner": ${row.nativeOwner ? "true" : "false"}, "extended": ${row.extended ? "true" : "false"} }`,
        );
    }
    let entries: string[] = [];
    for (let i: uint32 = 0; i < rowCount(manifest.exports); i += 1) {
        const row = rowAt(manifest.exports, i);
        const flags = `"fails": ${row.fails ? "true" : "false"}, "waits": ${row.waits ? "true" : "false"}, "task": ${row.task ? "true" : "false"}`;
        entries.push(
            `{ "module": ${quoted(row.module)}, "name": ${quoted(row.name)}, "symbol": ${quoted(row.symbol)}, "types": ${texts(row.types)}, ${flags} }`,
        );
    }
    return `{
  "target": "rust",
  "program": ${quoted(program)},
  "profile": "release",
  "start": ${quoted(manifest.start ? "main.rs" : "lib.rs")},
  "exports": ${listed(entries)},
  "types": ${listed(types)},
  "rust": { "version": ${quoted(pinned)}, "edition": ${quoted(edition)} },
  "runtime": ${quoted(version())},
  "files": ${texts(manifest.files)},
  "packages": ${listed(packages)}
}
`;
}
