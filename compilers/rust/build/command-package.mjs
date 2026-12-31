// Stage the Rust command for the JavaScript seed and the native compiler.
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { portable } from "@tsonic/host/build";

import { sources as backendSources } from "./target-sources.mjs";

const project = new URL("../build/project.mjs", import.meta.resolve("@tsonic/javascript"));
export const { compilerImports } = await import(project);
const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the compiler that is built.
const platform = join(root, "dist/compiler/platform.mjs");
const hosts = new Map([
    ["backend/libraries/bytes.ts", join(root, "reader/bytes.mjs")],
    ["backend/libraries/tool.ts", join(root, "reader/tool.mjs")],
]);
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../../../cli/command/src"),
    slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
export const placed = (path, text) =>
    text
        .replace(/ from "(\.\.\/)+reader\//g, prefix => prefix.replace("reader/", "libraries/"))
        .replace(/^import .* from "tsonic\/core";\n/m, "")
        .replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
            const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : "frontend/" + name);
            return ` from "${target.startsWith(".") ? target : "./" + target}";`;
        });

// The checker reads the native contracts from the staged declarations.
// The seed needs only a module path for its JavaScript bindings.
export async function commandSources() {
    const frontend = await portable(),
        sources = new Map();
    const modules = new Set(frontend.spec.modules.map(row => row.source));
    const add = (path, bytes, native = null) => sources.set(path, { text: placed(path, bytes.toString()), native });
    for (const { path, bytes } of frontend.files) {
        add("frontend/" + path, bytes, modules.has(path) ? platform : null);
    }
    await backendSources(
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
            const path = "backend/" + folder + "/" + name;
            add(path, await readFile(file), hosts.get(path) ?? null);
        }
    }
    return sources;
}

// Keep the contracts on the declarations. Only the native package imports their Rust implementations.
function nativeTool(source) {
    const imports = [];
    const declarations = source.replace(
        /attr\(native\(\{ (?=fails:)(?:(?!attr\().)*?export declare function (\w+)\(/gs,
        (declaration, name) => {
            imports.push(name + " as native_" + name);
            return declaration.replace("fails:", "binds: native_" + name + ", fails:");
        },
    );
    if (!imports.length || imports.length !== source.match(/export declare function /g)?.length) {
        throw Error("Incomplete Rust tool bindings");
    }
    return "import { " + imports.join(", ") + ' } from "./tool.rs";\n' + declarations;
}

// Both Rust consumers start from a fresh inventory. The Node seed stays separate.
export async function nativeSources() {
    const files = await commandSources();
    const tool = files.get("backend/libraries/tool.ts");
    tool.text = nativeTool(tool.text);
    tool.native = join(root, "reader/tool.rs");
    const { selfBuildSources } = await import("@tsonic/host/build");
    const bodies = await selfBuildSources("utf8");
    const frontend = ["bitcast", "choice", "core", "input", "names", "unicode", "utf8", "words"];
    for (const name of frontend) {
        const path = "platform/" + name + ".ts";
        bodies.set("frontend/" + path, await readFile(join(root, "host", name + ".ts"), "utf8"));
    }
    bodies.set("backend/libraries/bytes.ts", await readFile(join(root, "host/backend/bytes.ts"), "utf8"));
    for (const [path, body] of bodies) {
        const addition = path === "frontend/platform/units.ts" || path === "frontend/platform/bitcast.ts";
        if (files.has(path) === addition) {
            throw Error("Unexpected compiler module " + path);
        }
        files.set(path, { text: placed(path, body), native: null });
    }
    return files;
}

async function forNode(write, output) {
    const dependencies = {};
    for (const name of ["node-js", "common"]) {
        const provider = JSON.parse(await readFile(join(root, "node_modules/@tsonic", name, "package.json"), "utf8"));
        dependencies[provider.name] = provider.version;
    }
    await write(
        "package.json",
        JSON.stringify({ name: "tsonic-rust", private: true, type: "module", dependencies }, null, 4) + "\n",
    );
    await symlink(join(root, "node_modules"), join(output, "node_modules"));
}

export async function commandPackage(directory, reader = null) {
    if (!existsSync(platform)) {
        throw new Error(
            "Missing dist/compiler/platform.mjs. Run npm run build -- --runtime in tsonic-rust before staging the command.",
        );
    }
    await mkdir(directory, { recursive: true });
    // Node resolves the native re-exports from the real location of the generated package.
    const output = await realpath(directory);
    const write = async (path, content) => {
        await mkdir(dirname(join(output, path)), { recursive: true });
        await writeFile(join(output, path), content, { flag: "wx" });
    };
    const sources = await commandSources();
    let main = "src/backend/command/main.ts";
    if (reader !== null) {
        const host = "backend/command/host-command.ts";
        const projection = "backend/command/reader.ts";
        if (sources.has(host) || sources.has(projection)) {
            throw new Error("Duplicate service command module");
        }
        const entry = await readFile(new URL("./host-command.ts", import.meta.url), "utf8");
        sources.set(host, { text: placed(host, entry), native: null });
        sources.set(projection, { text: placed(projection, await readFile(reader, "utf8")), native: null });
        main = "src/" + host;
    }
    await forNode(write, output);
    for (const [path, { text }] of sources) {
        await write("src/" + path, text);
    }
    const settings = { main, autoImport: compilerImports, targets: ["js"] };
    await write("tsonic.json", JSON.stringify(settings) + "\n");
    return { output, sources, settings };
}

if (import.meta.main) {
    if (process.argv.length !== 3) {
        throw new Error("Usage: node build/command-package.mjs NEW_DIRECTORY");
    }
    await commandPackage(resolve(process.argv[2]));
}
