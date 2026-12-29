// Projects with packages for the tests of the reader, and what these tests ask for.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, find } from "../../reader/describe.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
export function host(context) {
    const made = folder(context);
    writeFileSync(join(made, "package.json"), '{"private":true,"type":"module"}');
    cpSync(new URL("./node-types/", import.meta.url), join(made, "node-types"), { recursive: true });
    return made;
}
mkdirSync(join(root, ".temp"), { recursive: true });

export function folder(context) {
    const made = mkdtempSync(join(root, ".temp/libraries-"));
    context.after(() => rmSync(made, { recursive: true }));
    return made;
}

// A folder without packages, also in the folders around it.
export function outside(context) {
    const made = mkdtempSync(join(tmpdir(), "tsonic-js-libraries-"));
    context.after(() => rmSync(made, { recursive: true }));
    return made;
}

// A project with packages: { "place": { name, version, types } }.
export function project(context, packages) {
    const made = folder(context);
    for (const [place, { name, version, types }] of Object.entries(packages)) {
        const at = join(made, place);
        mkdirSync(at, { recursive: true });
        writeFileSync(
            join(at, "package.json"),
            JSON.stringify({
                name,
                version,
                type: "module",
                exports: { types: "./index.d.ts", default: "./index.js" },
            }),
        );
        writeFileSync(join(at, "index.d.ts"), types);
        writeFileSync(join(at, "index.js"), "");
    }
    return made;
}
// A project with the packages of test/reader/packages.
export function installed(context) {
    const made = folder(context);
    cpSync(new URL("./packages/", import.meta.url), join(made, "node_modules"), { recursive: true });
    return made;
}
export const one = (types, version = "1.0.0") => ({ "node_modules/sample": { name: "sample", version, types } });
export const wanted = (from, uses, members = []) =>
    describe(
        from,
        uses.map(([name, names]) => ({ library: find(name, from), names })),
        members,
    );
export const sample = (context, types, names, members) =>
    wanted(project(context, one(types)), [["sample", names]], members)[0];

// Calls in the reader fixtures. Test declarations include uses beyond the provider itself.
export const needed = {
    fs: ["writeFileSync", "readFileSync", "mkdirSync", "rmSync", "readdirSync"],
    "fs/promises": ["stat", "readFile"],
    path: ["join"],
    process: ["cwd", "argv"],
    crypto: ["hash", "randomBytes"],
    "timers/promises": ["setTimeout"],
    child_process: ["spawnSync"],
};
export const members = ["recursive", "force", "mode", "encoding", "size", "isDirectory", "status", "stdout"];
export const packages = [
    [
        "texts",
        [
            "count",
            "version",
            "increase",
            "map",
            "longest",
            "later",
            "failing",
            "sum",
            "waiting",
            "split",
            "show",
            "rule",
            "check",
        ],
    ],
];
export const fields = ["kind", "text", "at", "name", "upper", "limit", "accept"];
