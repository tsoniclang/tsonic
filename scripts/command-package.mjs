// The command `tsonic-mojo` as one package that a command of Tsonic can check and build: the frontend, the command, the reader of
// packages and this backend, for the target `js` or `mojo`:
//   node scripts/command-package.mjs js NEW_DIRECTORY
//   node scripts/node-command.mjs NEW_DIRECTORY
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portable, selfBuildSources, targetSources } from "@tsonic/host/build";

export const javascript = new URL("../", import.meta.resolve("@tsonic/javascript"));
export const { compilerImports } = await import(new URL("scripts/project.mjs", javascript));
const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the compiler that is built.
const platform = fileURLToPath(new URL("dist/compiler/platform.mjs", javascript));
const hosts = new Map([
    ["libraries/tool.ts", join(root, "libraries/tool.mjs")],
    ["libraries/bytes.ts", join(root, "libraries/bytes.mjs")],
]);
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../command"), slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
const placed = (path, text) => text.replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
    if (name.startsWith("tsonic/")) return whole;
    const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : name.startsWith("mojo/") ? "backend/libraries/" + name.slice(5) : "frontend/" + name);
    return ` from "${target.startsWith(".") ? target : "./" + target}";`;
});

// The sources by their path: { text, rules, native }. `rules` is null for a module without functions without a body, and
// `native` is the file with their code.
export async function commandSources() {
    const frontend = await portable(), sources = new Map();
    const named = new Map(frontend.spec.modules.map(row => [row.source, row.rules]));
    const add = (path, bytes, rules = null, native = null) => sources.set(path, { text: placed(path, bytes.toString()), rules, native });
    for (const { path, bytes } of frontend.files) add("frontend/" + path, bytes, named.get(path), platform);
    await targetSources(root, (path, bytes, external) => add("backend/" + path, bytes, external?.rules, external ? platform : null), () => {});
    for (const path of (await readdir(shared, { recursive: true })).map(slashed)) {
        if (path.endsWith(".ts")) add("command/" + path, await readFile(join(shared, path)));
    }
    for (const folder of ["command", "libraries"]) for (const name of (await readdir(join(root, folder))).filter(name => name.endsWith(".ts"))) {
        const file = join(root, folder, name), rules = file.replace(/ts$/, "rules.json");
        add(`backend/${folder}/${name}`, await readFile(file), existsSync(rules) ? JSON.parse(await readFile(rules, "utf8")) : null, hosts.get(folder + "/" + name));
    }
    return sources;
}

// Native implementations are bound by the build through the table above.
async function forNode(write, output) {
    const { name, version } = JSON.parse(await readFile(join(root, "node_modules/@tsonic/node-js/package.json"), "utf8"));
    await write("package.json", JSON.stringify({ name: "tsonic-mojo", private: true, type: "module", dependencies: { [name]: version } }, null, 4) + "\n");
    await symlink(join(root, "node_modules"), join(output, "node_modules"));
}

// The module of the package in whose place a file of `platform` stands.
const replaced = new Map([["bytes", "backend/libraries/bytes"]]);

// Replace the host declarations with the Tsonic implementation for Mojo.
export async function onMojo(sources) {
    for (const [path, text] of await selfBuildSources("utf8")) {
        sources.set(path, { text: placed(path, text), rules: null });
    }
    for (const file of (await readdir(join(root, "platform"), { recursive: true })).map(slashed)) {
        const [name, ending] = posix.basename(file).split(/\.(.*)/s), path = replaced.get(name) ?? "frontend/platform/" + name;
        if (ending !== "ts") continue;
        const rules = join(root, "platform", file.replace(/\.ts$/, ".rules.json"));
        if (path !== "frontend/platform/bitcast" && !sources.has(path + ".ts")) throw new Error("Nothing declares platform/" + file);
        sources.set(path + ".ts", { text: placed(path + ".ts", await readFile(join(root, "platform", file), "utf8")), rules: existsSync(rules) ? JSON.parse(await readFile(rules, "utf8")) : null });
    }
}

// What it has for Mojo: the files of `platform` in the place of the declarations, and the native files.
async function forMojo(write, sources, javascript) {
    await onMojo(sources);
    const packages = new Set([""]), native = new Map();
    if (javascript) {
        native.set("backend/command/reader.mojo", join(javascript, "command/reader.mojo"));
        native.set("backend/command/installation.mojo", join(root, "libraries/installation.mojo"));
    } else {
        for (const file of ["tool.mojo", "digest.mojo", "installation.mojo"]) {
            native.set("backend/libraries/" + file, join(root, "libraries", file));
        }
    }
    for (const [path, file] of native) {
        await write("src/" + path, await readFile(file));
        for (let folder = posix.dirname(path); folder !== "."; folder = posix.dirname(folder)) packages.add(folder + "/");
    }
    for (const folder of packages) await write(`src/${folder}__init__.mojo`, "");
}

// The JavaScript target supplies its sources. Only the host platform and reader differ.
async function forJavaScript(javascript) {
    const { commandSources } = await import(pathToFileURL(join(javascript, "scripts/command-package.mjs")));
    const sources = await commandSources();
    const reader = join(javascript, "command/reader.mojo");
    const source = async (path, file, rules = null) => {
        sources.set(path, { text: placed(path, await readFile(file, "utf8")), rules });
    };
    await source("backend/command/reader.ts", reader + ".ts", JSON.parse(await readFile(reader + ".rules.json", "utf8")));
    await source("backend/libraries/bytes.ts", join(root, "libraries/bytes.ts"));
    return sources;
}

export async function commandPackage(target, directory, javascript = null) {
    await mkdir(directory, { recursive: true });
    const output = await realpath(directory);
    const write = async (path, content) => {
        await mkdir(dirname(join(output, path)), { recursive: true });
        await writeFile(join(output, path), content, { flag: "wx" });
    };
    const sources = javascript ? await forJavaScript(javascript) : await commandSources();
    if (target === "js") await forNode(write, output);
    else await forMojo(write, sources, javascript);
    for (const [path, { text, rules }] of sources) {
        await write("src/" + path, text);
        if (rules !== null) await write("src/" + path.replace(/ts$/, "rules.json"), JSON.stringify(rules, null, 4) + "\n");
    }
    await write("tsonic.json", JSON.stringify({ autoImport: compilerImports, main: "src/backend/command/main.ts", targets: [target] }) + "\n");
}

if (import.meta.main) {
    const [, , target, output] = process.argv;
    if (process.argv.length !== 4 || !["js", "mojo"].includes(target)) throw new Error("Usage: node scripts/command-package.mjs js|mojo NEW_DIRECTORY");
    await commandPackage(target, resolve(output));
}
