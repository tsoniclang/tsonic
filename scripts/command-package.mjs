// The command `tsonic-js` and the programming interface as one package that the command can build: the frontend, the command
// and this backend.
//   node scripts/command-package.mjs NEW_DIRECTORY
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { portable, targetSources } from "@tsonic/host/build";
import { compilerImports } from "./project.mjs";

export const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the package that is built. During its build they are not there yet.
export const platform = join(root, "dist/compiler/platform.mjs");
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../command"), slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
const placed = (path, text) => text.replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
    if (name.startsWith("tsonic/")) return whole;
    const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : "frontend/" + name);
    return ` from "${target.startsWith(".") ? target : "./" + target}";`;
});

// The functions of the interface, as the declarations of a repository name them.
const declared = async file => Array.from((await readFile(file, "utf8")).matchAll(/^export function (\w+)/gm), ([, name]) => name);

// What JavaScript calls: the functions of each file.
export async function commandExports() {
    return {
        "backend/command/main.ts": ["main"],
        "frontend/index.ts": await declared(new URL("host.d.ts", import.meta.resolve("@tsonic/host/build"))),
        "backend/src/index.ts": await declared(join(root, "compiler/target.d.ts")),
    };
}

// The sources by their path: { text, rules, native }. `rules` is null for a module without functions without a body, and
// `native` is the file with their code. `further` has files that are not in `command`.
export async function commandSources(further = []) {
    const frontend = await portable(), sources = new Map();
    const named = new Map(frontend.spec.modules.map(row => [row.source, row.rules]));
    const add = (path, bytes, rules = null, native = null) => sources.set(path, { text: placed(path, bytes.toString()), rules, native });
    for (const { path, bytes } of frontend.files) add("frontend/" + path, bytes, named.get(path), platform);
    await targetSources(root, (path, bytes, external) => add("backend/" + path, bytes, external?.rules, external ? platform : null), () => {});
    for (const path of (await readdir(shared, { recursive: true })).map(slashed)) {
        if (path.endsWith(".ts")) add("command/" + path, await readFile(join(shared, path)));
    }
    const own = (await readdir(join(root, "command"))).filter(path => path.endsWith(".ts") && !path.endsWith(".mojo.ts")).map(path => "command/" + path);
    for (const path of [...own, ...further]) {
        const file = join(root, path), rules = file.replace(/ts$/, "rules.json");
        const host = path === "command/reader.ts" ? join(root, "command/reader.mjs") : null;
        add("backend/" + path, await readFile(file), existsSync(rules) ? JSON.parse(await readFile(rules, "utf8")) : null, host);
    }
    return sources;
}

export const rulesText = rules => JSON.stringify(rules, null, 4) + "\n";
export function hostRole(row) {
    if (row.native === platform) return "platform";
    if (row.native === join(root, "command/reader.mjs")) return "reader";
    throw new Error("Unrecognized compiler input " + row.native);
}

export async function commandPackage(directory) {
    await mkdir(directory, { recursive: true });
    const output = await realpath(directory);
    const write = async (path, content) => {
        await mkdir(dirname(join(output, path)), { recursive: true });
        await writeFile(join(output, path), content, { flag: "wx" });
    };
    const tsonicCompilerHosts = {};
    for (const [path, row] of await commandSources()) {
        const { text, rules, native } = row;
        await write("src/" + path, text);
        if (rules === null) continue;
        await write("src/" + path.replace(/ts$/, "rules.json"), rulesText(rules));
        if (native) tsonicCompilerHosts[path] = hostRole(row);
    }
    const { version, dependencies, devDependencies } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await write("package.json", JSON.stringify({ name: "tsonic-js", version, private: true, type: "module", dependencies, devDependencies, tsonicCompilerHosts }, null, 4) + "\n");
    const exports = Object.fromEntries(Object.entries(await commandExports()).map(([path, names]) => ["src/" + path, names]));
    await write("tsonic.json", JSON.stringify({ autoImport: compilerImports, targets: { js: { exports } } }, null, 4) + "\n");
    const modules = join(output, "node_modules");
    await mkdir(join(modules, "@tsonic"), { recursive: true });
    await symlink(root, join(modules, "@tsonic/javascript"), "dir");
    for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
        await symlink(join(root, "node_modules", name), join(modules, name), "dir");
    }
}

if (import.meta.main) {
    if (process.argv.length !== 3) throw new Error("Usage: node scripts/command-package.mjs NEW_DIRECTORY");
    await commandPackage(resolve(process.argv[2]));
}
