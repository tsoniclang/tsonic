// The command `tsonic-mojo` as one package that a command of Tsonic can check and build: the frontend, the command, the reader of
// packages and this backend, for the target `js` or `mojo`:
//   node build/command-package.mjs js NEW_DIRECTORY
//   node build/node-command.mjs NEW_DIRECTORY
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { portable, selfBuildSources, targetSources } from "@tsonic/host/build";

export const javascript = new URL("../", import.meta.resolve("@tsonic/javascript"));
export const { compilerImports } = await import(new URL("build/project.mjs", javascript));
const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the compiler that is built.
const platform = fileURLToPath(new URL("dist/compiler/platform.mjs", javascript));
const hosts = new Map([
    ["libraries/tool.ts", join(root, "reader/tool.mjs")],
    ["libraries/bytes.ts", join(root, "reader/bytes.mjs")],
]);
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../../../cli/command/src"),
    slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
const placed = (path, text) =>
    text
        .replace(/ from "(\.\.\/)+reader\//g, prefix => prefix.replace("reader/", "libraries/"))
        .replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
            if (name.startsWith("tsonic/")) {
                return whole;
            }
            const target = posix.relative(
                posix.dirname(path),
                name.startsWith("command/")
                    ? name
                    : name.startsWith("mojo/")
                      ? "backend/libraries/" + name.slice(5)
                      : "frontend/" + name,
            );
            return ` from "${target.startsWith(".") ? target : "./" + target}";`;
        });

// Shared binds contracts in the source. The native path supplies only the implementation.
export async function commandSources() {
    const frontend = await portable(),
        sources = new Map();
    const hostsOfFrontend = new Set(frontend.spec.modules.map(row => row.source));
    const add = (path, bytes, native = null) => sources.set(path, { text: placed(path, bytes.toString()), native });
    for (const { path, bytes } of frontend.files) {
        add("frontend/" + path, bytes, hostsOfFrontend.has(path) ? platform : null);
    }
    await targetSources(
        root,
        (path, bytes, external) => add("backend/" + path, bytes, external ? platform : null),
        () => {},
    );
    for (const path of (await readdir(shared, { recursive: true })).map(slashed)) {
        if (path.endsWith(".ts")) {
            add("command/" + path, await readFile(join(shared, path)));
        }
    }
    for (const [folder, directory] of [
        ["command", "command"],
        ["libraries", "reader"],
    ]) {
        for (const name of (await readdir(join(root, directory))).filter(name => name.endsWith(".ts"))) {
            const file = join(root, directory, name);
            add(`backend/${folder}/${name}`, await readFile(file), hosts.get(folder + "/" + name));
        }
    }
    return sources;
}

// Native implementations are bound by the build through the table above.
async function forNode(write, output) {
    const { name, version } = JSON.parse(
        await readFile(join(root, "node_modules/@tsonic/node-js/package.json"), "utf8"),
    );
    await write(
        "package.json",
        JSON.stringify(
            { name: "tsonic-mojo", private: true, type: "module", dependencies: { [name]: version } },
            null,
            4,
        ) + "\n",
    );
    await symlink(join(root, "node_modules"), join(output, "node_modules"));
}

// The module of the package in whose place a file of `platform` stands.
const replaced = new Map([
    ["bytes", "backend/libraries/bytes"],
    ["tool", "backend/libraries/tool"],
]);

// Replace the host declarations with the Tsonic implementation for Mojo.
export async function onMojo(sources) {
    const shared = await selfBuildSources("utf8");
    for (const [path, text] of shared) {
        sources.set(path, { text: placed(path, text) });
    }
    for (const file of (await readdir(join(root, "host"), { recursive: true })).map(slashed)) {
        const [name, ending] = posix.basename(file).split(/\.(.*)/s),
            path = replaced.get(name) ?? "frontend/platform/" + name;
        if (ending !== "ts" || shared.has(path + ".ts") || (name === "tool" && !sources.has(path + ".ts"))) {
            continue;
        }
        if (path !== "frontend/platform/bitcast" && !sources.has(path + ".ts")) {
            throw new Error("Nothing declares platform/" + file);
        }
        sources.set(path + ".ts", { text: placed(path + ".ts", await readFile(join(root, "host", file), "utf8")) });
    }
}

// What it has for Mojo: the files of `platform` in the place of the declarations, and the native files.
async function forMojo(write, sources, javascript) {
    await onMojo(sources);
    const packages = new Set([""]),
        native = new Map();
    if (javascript) {
        native.set("backend/command/reader.mojo", join(javascript, "command/reader.mojo"));
        native.set("backend/command/installation.mojo", join(root, "reader/installation.mojo"));
    } else {
        for (const file of ["tool.mojo", "digest.mojo", "installation.mojo"]) {
            native.set("backend/libraries/" + file, join(root, "reader", file));
        }
    }
    for (const [path, file] of native) {
        await write("src/" + path, await readFile(file));
        for (let folder = posix.dirname(path); folder !== "."; folder = posix.dirname(folder)) {
            packages.add(folder + "/");
        }
    }
    for (const folder of packages) {
        await write(`src/${folder}__init__.mojo`, "");
    }
}

// The JavaScript target supplies its sources. Only the host platform and reader differ.
async function forJavaScript(javascript) {
    const { commandSources } = await import(pathToFileURL(join(javascript, "build/command-package.mjs")));
    const sources = await commandSources();
    const reader = join(javascript, "command/reader.mojo");
    const source = async (path, file) => {
        sources.set(path, { text: placed(path, await readFile(file, "utf8")) });
    };
    await source("backend/command/reader.ts", reader + ".ts");
    await source("backend/libraries/bytes.ts", join(root, "reader/bytes.ts"));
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
    if (target === "js") {
        await forNode(write, output);
    } else {
        await forMojo(write, sources, javascript);
    }
    for (const [path, { text }] of sources) {
        await write("src/" + path, text);
    }
    await write(
        "tsonic.json",
        JSON.stringify({ autoImport: compilerImports, main: "src/backend/command/main.ts", targets: [target] }) + "\n",
    );
}

if (import.meta.main) {
    const [, , target, output] = process.argv;
    if (process.argv.length !== 4 || !["js", "mojo"].includes(target)) {
        throw new Error("Usage: node build/command-package.mjs js|mojo NEW_DIRECTORY");
    }
    await commandPackage(target, resolve(output));
}
