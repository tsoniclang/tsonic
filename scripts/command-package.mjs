// Stage the Rust command for the JavaScript bootstrap. Native self-build is slice 9.
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { portable } from "@tsonic/host/build";

import { sources as backendSources } from "./target-sources.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the compiler that is built.
const platform = join(root, "dist/compiler/platform.mjs");
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../command"), slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
export const placed = (path, text) => text.replace(/^import .* from "tsonic\/core";\n/m, "").replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
    const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : "frontend/" + name);
    return ` from "${target.startsWith(".") ? target : "./" + target}";`;
});

// The checker reads the native contracts from the staged declarations.
// The seed needs only a module path for its JavaScript bindings.
export async function commandSources() {
    const frontend = await portable(), sources = new Map();
    const modules = new Set(frontend.spec.modules.map(row => row.source));
    const add = (path, bytes, native = null) => sources.set(path, { text: placed(path, bytes.toString()), native });
    for (const { path, bytes } of frontend.files) add("frontend/" + path, bytes, modules.has(path) ? platform : null);
    await backendSources((path, bytes, external) => add("backend/" + path, bytes, external ? platform : null), () => {});
    for (const path of (await readdir(shared, { recursive: true })).map(slashed)) {
        if (path.endsWith(".ts")) add("command/" + path, await readFile(join(shared, path)));
    }
    for (const folder of ["command", "libraries"]) for (const name of (await readdir(join(root, folder))).filter(name => name.endsWith(".ts"))) {
        const file = join(root, folder, name);
        const native = file.replace(/ts$/, "mjs");
        add("backend/" + folder + "/" + name, await readFile(file), existsSync(native) ? native : null);
    }
    return sources;
}

// Both Rust consumers start from a fresh inventory. The Node seed stays separate.
export async function nativeSources() {
    const files = await commandSources();
    const { selfBuildSources } = await import("@tsonic/host/build");
    const bodies = await selfBuildSources("utf8");
    const frontend = ["bitcast", "choice", "core", "input", "list", "names", "unicode", "utf8", "words"];
    for (const name of frontend) {
        const path = "platform/" + name + ".ts";
        bodies.set("frontend/" + path, await readFile(join(root, path), "utf8"));
    }
    bodies.set("backend/libraries/bytes.ts", await readFile(join(root, "platform/backend/bytes.ts"), "utf8"));
    for (const [path, body] of bodies) {
        const addition = path === "frontend/platform/units.ts" || path === "frontend/platform/bitcast.ts";
        if (files.has(path) === addition) throw Error("Unexpected compiler module " + path);
        files.set(path, { text: placed(path, body), native: null });
    }
    return files;
}

// What the package has for Node: beside each declaration a file that passes on the function which has the code.
async function forNode(write, output, sources) {
    const tool = "bootstrap/libraries/tool.mjs";
    const version = JSON.parse(await readFile(join(root, "package.json"), "utf8")).version;
    const provider = JSON.parse(await readFile(join(root, "node_modules/@tsonic/node-js/package.json"), "utf8"));
    await write("bootstrap/package.json", JSON.stringify({ version }));
    await write(tool, await readFile(join(root, "libraries/tool.mjs")));
    for (const [path, { text, native }] of sources) {
        if (native === null) continue;
        const names = [...new Set(Array.from(text.matchAll(/\bexport\s+declare\s+function\s+(\w+)/g), match => match[1]))];
        const file = path === "backend/libraries/tool.ts" ? join(output, tool) : native;
        const from = slashed(relative(dirname(join(output, "src", path)), file));
        await write("src/" + path.replace(/ts$/, "mjs"), `export { ${names.join(", ")} } from "${from}";\n`);
    }
    await write("package.json", JSON.stringify({ name: "tsonic-rust", private: true, type: "module", dependencies: { [provider.name]: provider.version } }, null, 4) + "\n");
    await symlink(join(root, "node_modules"), join(output, "node_modules"));
}

export async function commandPackage(directory, reader = null) {
    if (!existsSync(platform)) {
        throw new Error("Missing dist/compiler/platform.mjs. Run npm run build -- --runtime in tsonic-rust before staging the command.");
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
        if (sources.has(host) || sources.has(projection)) throw new Error("Duplicate service command module");
        const entry = await readFile(new URL("./host-command.ts", import.meta.url), "utf8");
        await write("src/" + host, placed(host, entry));
        await write("src/" + projection, placed(projection, await readFile(reader, "utf8")));
        main = "src/" + host;
    }
    await forNode(write, output, sources);
    for (const [path, { text }] of sources) await write("src/" + path, text);
    await write("tsonic.json", JSON.stringify({ main, autoImport: ["lang:all"], targets: ["js"] }) + "\n");
}

if (import.meta.main) {
    if (process.argv.length !== 3) throw new Error("Usage: node scripts/command-package.mjs NEW_DIRECTORY");
    await commandPackage(resolve(process.argv[2]));
}
