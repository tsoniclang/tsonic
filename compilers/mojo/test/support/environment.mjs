// A client with Tsonic packages from npm and a local Pixi environment for native libraries.
import {
    accessSync,
    chmodSync,
    constants,
    cpSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    realpathSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

function compiler(env) {
    if (env.TSONIC_MOJO) {
        return resolve(env.TSONIC_MOJO);
    }
    for (const directory of (env.PATH ?? "").split(delimiter)) {
        const file = resolve(directory, "mojo");
        try {
            accessSync(file, constants.X_OK);
            if (statSync(file).isFile()) {
                return file;
            }
        } catch (error) {
            if (!["ENOENT", "ENOTDIR", "EACCES"].includes(error.code)) {
                throw error;
            }
        }
    }
    throw new Error("No executable mojo on PATH. Set TSONIC_MOJO to the compiler path.");
}

// Where Mojo has its own library: beside an environment of pixi, or in the package of Python.
function standard(tool) {
    const root = join(dirname(tool), "../lib"),
        own = join(root, "mojo/std.mojoc");
    if (existsSync(own)) {
        return own;
    }
    const python = readdirSync(root).find(name => name.startsWith("python"));
    return join(root, python, "site-packages/modular/lib/mojo/std.mojoc");
}

function metadata(path) {
    return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {};
}

function install(folder, { tsonic, name, version, depends = [] }) {
    const manifest = metadata(join(tsonic, "package.json"));
    const dependencies = Object.fromEntries(depends.map(dep => [dep.split(" ")[0], "*"]));
    const published = { name, version, dependencies, ...manifest };
    const at = join(folder, "node_modules", published.name);
    mkdirSync(at, { recursive: true });
    writeFileSync(join(at, "package.json"), JSON.stringify(published));
    // The client's environment may itself be under the checkout.
    for (const file of published.files ?? ["tsonic.json", "src", "pixi.toml"]) {
        const source = join(tsonic, file);
        if (file === "pixi.toml" && !published.files && !existsSync(source)) {
            continue;
        }
        cpSync(source, join(at, file), { recursive: true });
    }
    return published;
}

function record(root, { name, version, depends = [] }) {
    writeFileSync(join(root, "conda-meta", `${name}-${version}-0.json`), JSON.stringify({ name, version, depends }));
}

// For a real provider's client tests install the lowest supported native versions.
// Dependency diagnostics use explicit records instead.
function fixture(root, library) {
    const file = join(library, "pixi.toml");
    if (!existsSync(file)) {
        return;
    }
    for (const row of readFileSync(file, "utf8").matchAll(/^([\w-]+)\s*=\s*"(?:==|>=)([\d.]+).*"$/gm)) {
        record(root, { name: row[1], version: row[2] });
    }
}

// Model the private dependency of an installed wrapper without adding it to the user's package.
const librariesRoot = fileURLToPath(new URL("../../../libs/", import.meta.resolve("@tsonic/host/build")));

// The application and the installed wrapper see one instance of the common driver.
// The platform resolves the generated service from the common run through node_modules.
function installDriver(folder, manifest, direct, service) {
    const wrapper = join(folder, "node_modules/@tsonic/mojo");
    const common = install(folder, { tsonic: join(librariesRoot, "common") });
    install(folder, { tsonic: join(librariesRoot, "platform/mojo") });
    if (service) {
        cpSync(realpathSync(service), join(folder, "node_modules/@tsonic/service"), { recursive: true });
    }
    if (!existsSync(join(wrapper, "package.json"))) {
        mkdirSync(wrapper, { recursive: true });
        const dependencies = { [common.name]: common.version };
        writeFileSync(join(wrapper, "package.json"), JSON.stringify({ name: "@tsonic/mojo", dependencies }));
    }
    if (direct) {
        (manifest.dependencies ??= {})[common.name] = common.version;
    }
}

export function environment(folder, packages = [], { manifest = true, env = process.env, common = false } = {}) {
    const tool = compiler(env);
    const root = join(folder, ".pixi/envs/default"),
        libraries = join(root, "lib/mojo");
    for (const path of [join(root, "bin"), libraries, join(root, "conda-meta")]) {
        mkdirSync(path, { recursive: true });
    }
    writeFileSync(join(root, "bin/mojo"), `#!/bin/sh\nexec "${tool}" "$@"\n`);
    chmodSync(join(root, "bin/mojo"), 0o755);
    const std = standard(tool),
        max = join(dirname(std), "max.mojoc");
    symlinkSync(std, join(libraries, "std.mojoc"));
    if (existsSync(max)) {
        symlinkSync(max, join(libraries, "max.mojoc"));
    }
    const file = join(folder, "package.json"),
        project = metadata(file);
    installDriver(folder, project, common, env.TSONIC_SERVICE);
    let wanted = "";
    for (const row of packages) {
        if (row.tsonic !== undefined) {
            const { name, version } = install(folder, row);
            if (row.direct !== false) {
                (project.dependencies ??= {})[name] = version;
            }
            if (row.fixture) {
                fixture(root, row.tsonic);
            }
        } else {
            record(root, row);
            if (row.mojo !== undefined) {
                cpSync(row.mojo, join(libraries, row.name), { recursive: true });
            }
            if (row.direct !== false) {
                wanted += `${row.name} = "*"\n`;
            }
        }
    }
    if (manifest) {
        if (project.dependencies) {
            writeFileSync(file, JSON.stringify({ private: true, type: "module", ...project }));
        }
        writeFileSync(join(folder, "pixi.toml"), `[workspace]\nname = "test"\n\n[dependencies]\n${wanted}`);
    }
    return libraries;
}
