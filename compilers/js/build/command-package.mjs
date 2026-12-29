// The command `tsonic-js` and the programming interface as one package that the command can build: the frontend, the command
// and this backend.
//   node build/command-package.mjs NEW_DIRECTORY
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { dirname, join, posix, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { frontendEntries, portable, targetSources } from "@tsonic/host/build";
import { compilerImports, declaredFunctions } from "./project.mjs";

export const root = fileURLToPath(new URL("..", import.meta.url));
// The functions on text and bytes of the package that is built. During its build they are not there yet.
export const platform = join(root, "dist/compiler/platform.mjs");
const shared = join(fileURLToPath(import.meta.resolve("@tsonic/host/build")), "../../../../cli/command/src"),
    slashed = path => path.split(sep).join("/");

// The names `@command/run` and `@base/identity/id` as paths from the file at `path`.
const placed = (path, text) =>
    text.replace(/ from "@([a-z0-9/-]+)";$/gm, (whole, name) => {
        if (name.startsWith("tsonic/")) {
            return whole;
        }
        const target = posix.relative(posix.dirname(path), name.startsWith("command/") ? name : "frontend/" + name);
        return ` from "${target.startsWith(".") ? target : "./" + target}";`;
    });

// The functions of the interface, as the declarations of a repository name them.
const declared = async file => declaredFunctions(await readFile(file, "utf8"));

// What JavaScript calls: the functions of each file.
export async function commandExports() {
    return {
        "backend/command/main.ts": ["main"],
        "frontend/index.ts": await frontendEntries(),
        "backend/src/index.ts": await declared(join(root, "build/target.d.ts")),
    };
}

// Keep the implementation assignment separate from the declaration and its checked attributes.
export async function commandSources(further = []) {
    const frontend = await portable(),
        sources = new Map();
    const hosts = new Set(frontend.spec.modules.map(row => row.source));
    const add = (path, bytes, native = null) => sources.set(path, { text: placed(path, bytes.toString()), native });
    for (const { path, bytes } of frontend.files) {
        add("frontend/" + path, bytes, hosts.has(path) ? platform : null);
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
    const own = (await readdir(join(root, "command")))
        .filter(path => path.endsWith(".ts") && !path.endsWith(".mojo.ts"))
        .map(path => "command/" + path);
    for (const path of [...own, ...further]) {
        const host = path === "command/reader.ts" ? join(root, "command/reader.mjs") : null;
        add("backend/" + path, await readFile(join(root, path)), host);
    }
    return sources;
}

export function hostRole(row) {
    if (row.native === platform) {
        return "platform";
    }
    if (row.native === join(root, "command/reader.mjs")) {
        return "reader";
    }
    throw new Error("Unrecognized compiler input " + row.native);
}

const libraries = ["common", "node-js", "platform-js"];

// Keep package roots inside this installation so that npm lookup from common
// reaches the same platform as the wrapper. Link only their immutable contents.
export function installCommand(folder, replace) {
    const modules = join(folder, "node_modules/@tsonic");
    const wrapper = join(modules, "javascript");
    mkdirSync(wrapper, { recursive: true });
    const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    if (replace) {
        replace(manifest);
    }
    writeFileSync(join(wrapper, "package.json"), JSON.stringify(manifest));
    symlinkSync(join(root, "dist"), join(wrapper, "dist"), "dir");
    for (const name of libraries) {
        const from = join(root, "node_modules/@tsonic", name);
        const to = join(modules, name);
        mkdirSync(to);
        for (const file of ["package.json", "tsonic.json"]) {
            copyFileSync(join(from, file), join(to, file));
        }
        if (existsSync(join(from, "node-types"))) {
            // A symlink to the source package would resolve its imports against
            // a second copy of these declarations, changing nominal identity.
            cpSync(join(from, "src"), join(to, "src"), { recursive: true });
            cpSync(join(from, "node-types"), join(to, "node-types"), { recursive: true });
        } else {
            symlinkSync(join(from, "src"), join(to, "src"), "dir");
        }
    }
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
        await write("src/" + path, row.text);
        if (row.native) {
            tsonicCompilerHosts[path] = hostRole(row);
        }
    }
    const { version, dependencies, devDependencies } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await write(
        "package.json",
        JSON.stringify(
            {
                name: "tsonic-js",
                version,
                private: true,
                type: "module",
                dependencies,
                devDependencies,
                tsonicCompilerHosts,
            },
            null,
            4,
        ) + "\n",
    );
    const exports = Object.fromEntries(
        Object.entries(await commandExports()).map(([path, names]) => ["src/" + path, names]),
    );
    await write(
        "tsonic.json",
        JSON.stringify({ autoImport: compilerImports, targets: { js: { exports } } }, null, 4) + "\n",
    );
    const modules = join(output, "node_modules");
    installCommand(output);
    await symlink(join(root, "command"), join(modules, "@tsonic/javascript/command"), "dir");
    for (const name of Object.keys({ ...dependencies, ...devDependencies })) {
        if (!libraries.some(library => name === "@tsonic/" + library)) {
            await symlink(join(root, "node_modules", name), join(modules, name), "dir");
        }
    }
}

if (import.meta.main) {
    if (process.argv.length !== 3) {
        throw new Error("Usage: node build/command-package.mjs NEW_DIRECTORY");
    }
    await commandPackage(resolve(process.argv[2]));
}
