// Projects with packages for the tests of the reader, and what these tests ask for.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, find } from "../../libraries/describe.mjs";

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
        writeFileSync(join(at, "package.json"), JSON.stringify({ name, version, type: "module", exports: { types: "./index.d.ts", default: "./index.js" } }));
        writeFileSync(join(at, "index.d.ts"), types);
        writeFileSync(join(at, "index.js"), "");
    }
    return made;
}
// A project with the packages of test/libraries/packages.
export function installed(context) {
    const made = folder(context);
    cpSync(new URL("./packages/", import.meta.url), join(made, "node_modules"), { recursive: true });
    return made;
}
export const one = (types, version = "1.0.0") => ({ "node_modules/sample": { name: "sample", version, types } });
export const wanted = (from, uses, members = []) => describe(from, uses.map(([name, names]) => ({ library: find(name, from), names })), members);
export const sample = (context, types, names, members) => wanted(project(context, one(types)), [["sample", names]], members)[0];

// Calls in the reader fixtures. Test declarations include uses beyond the provider itself.
const text = "string", bytes = "Slice<uint8>";
export const needed = {
    path: { basename: ["path: string", "path: string, suffix: string"], dirname: ["path: string"], extname: ["path: string"], isAbsolute: ["path: string"],
        join: ["...paths: Slice<string>"], normalize: ["path: string"], relative: ["from: string, to: string"], resolve: ["...paths: Slice<string>"], sep: [""] },
    os: { EOL: [""], arch: [""], availableParallelism: [""], homedir: [""], hostname: [""], platform: [""], tmpdir: [""] },
    process: { argv: [""], cwd: [""], exit: ["code: float64"], pid: [""], platform: [""], stderr: [""], stdout: [""] },
    fs: { appendFileSync: ["path: string, data: string"], copyFileSync: ["src: string, dest: string"], existsSync: ["path: string"], lstatSync: ["path: string"],
        mkdirSync: ["path: string", "path: string, options: mkdirSync_options"], mkdtempSync: ["prefix: string"], readFileSync: ["path: string", "path: string, options: string"],
        readdirSync: ["path: string"], realpathSync: ["path: string"], renameSync: ["oldPath: string, newPath: string"], rmSync: ["path: string", "path: string, options: RmOptions"],
        statSync: ["path: string"], symlinkSync: ["target: string, path: string"], unlinkSync: ["path: string"], writeFileSync: [`file: string, data: ${text}`, `file: string, data: ${bytes}`] },
    crypto: { hash: [`algorithm: string, data: ${text}`, `algorithm: string, data: ${bytes}`], randomBytes: ["size: float64"], randomUUID: [""], createHash: ["algorithm: string"] },
    child_process: { spawnSync: ["command: string, args: Slice<string>", "command: string, args: Slice<string>, options: SpawnSyncOptionsWithStringEncoding"] },
    "fs/promises": { copyFile: ["src: string, dest: string"], mkdir: ["path: string"], mkdtemp: ["prefix: string"], readFile: ["path: string", "path: string, options: string"],
        readdir: ["path: string"], rename: ["oldPath: string, newPath: string"], rm: ["path: string"], stat: ["path: string"], writeFile: [`file: string, data: ${text}`, `file: string, data: ${bytes}`],
        unlink: ["path: string"] },
    "timers/promises": { setTimeout: ["delay: float64"] },
};
export const members = ["recursive", "force", "encoding", "size", "mtimeMs", "isFile", "isDirectory", "isSymbolicLink", "write", "status", "stdout", "stderr", "error", "update", "digest"];

export const packages = [["texts", ["Store", "Token", "Settings", "Token_Object", "count", "version", "increase", "map", "longest", "later", "failing", "split", "show", "read", "sum", "waiting", "compile", "rule", "check", "none"]],
    ["page", ["Page"]], ["tree", ["grow", "walk", "same", "Node", "Walker"]]];
export const fields = ["most", "named", "size", "label", "values", "set", "get", "each", "kind", "text", "at", "accept", "name", "upper", "limit", "as", "rules", "names", "render", "parse",
    "use", "html", "highlight", "value", "children", "parent", "enter", "order"];
