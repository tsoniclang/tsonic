import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { packLibrary, prepareLibrary, stageSystem } from "../../../tools/bridge/index.mjs";
import { bindings, roots } from "./selection.mjs";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const settings = json(join(import.meta.dirname, "../package.json"));
const systems = ["linux", "macos"];
const consumers = ["csharp", "mojo"];

function checkProducer(source) {
    const pkg = json(join(source, "package.json"));
    const producer = json(join(import.meta.dirname, "../producer/package.json"));
    if (pkg.name !== producer.name || pkg.version !== settings.version || pkg.version !== producer.version) {
        throw Error("Wrong Rust supplier or version");
    }
    const manifest = json(join(source, "out/rust/manifest.json"));
    const expected = Object.entries(roots).flatMap(([path, names]) =>
        names.map(name => path.slice("src/".length) + ":" + name),
    );
    const actual = manifest.exports.map(row => row.module + ":" + row.name);
    if (!isDeepStrictEqual(actual.sort(), expected.sort())) {
        throw Error("Wrong platform service selection");
    }
}

function pair(source, system, archive) {
    if (!/^lib[a-zA-Z0-9_]+\.a$/.test(archive)) {
        throw Error("Invalid library name");
    }
    const other = archive.slice(0, -2) + (system === "macos" ? ".dylib" : ".so");
    const expected = [archive, other];
    const directory = join(source, "lib", system);
    if (!isDeepStrictEqual(readdirSync(directory).sort(), expected)) {
        throw Error("Incomplete " + system + " service pair");
    }
    return expected.map(name => join("lib", system, name));
}

function outputs(source) {
    const pkg = json(join(source, "package.json"));
    const config = json(join(source, "tsonic.json"));
    if (
        pkg.name !== settings.name ||
        pkg.version !== settings.version ||
        !isDeepStrictEqual(pkg.dependencies, settings.dependencies) ||
        config.name !== "service:" ||
        !isDeepStrictEqual(config.targets, consumers)
    ) {
        throw Error("Wrong generated service package");
    }
    const files = [];
    const archives = config.archives.library;
    for (const system of systems) {
        const path = archives[system];
        if (!path?.startsWith("lib/" + system + "/")) {
            throw Error("Missing " + system + " archive");
        }
        files.push(...pair(source, system, path.slice(("lib/" + system + "/").length)));
    }
    for (const entry of readdirSync(join(source, "src"), { recursive: true, withFileTypes: true })) {
        if (entry.isDirectory()) {
            continue;
        }
        if (!entry.isFile() || !/\.ts$/.test(entry.name)) {
            throw Error("Unexpected reader input " + entry.name);
        }
        files.push(relative(source, join(entry.parentPath, entry.name)));
    }
    files.push("tsonic.json");
    for (const path of files) {
        if (!lstatSync(join(source, path)).isFile()) {
            throw Error("Expected a regular service file " + path);
        }
    }
    return files;
}

function place(source) {
    const directory = dirname(import.meta.dirname);
    const files = outputs(source);
    for (const path of ["src", "lib", "tsonic.json"]) {
        if (lstatSync(join(directory, path), { throwIfNoEntry: false })) {
            throw Error("Existing service output " + path);
        }
    }
    for (const path of files) {
        const target = join(directory, path);
        mkdirSync(dirname(target), { recursive: true });
        copyFileSync(join(source, path), target, constants.COPYFILE_EXCL);
    }
    return directory;
}

function prepare(source, destination, platforms) {
    checkProducer(source);
    return prepareLibrary(source, destination, {
        ...bindings,
        systems: platforms,
        consumers,
        prefix: "service",
        consumerPackage: settings.name,
        provider: "service:",
    });
}

// The local run consumes exactly the current machine's artifacts. Keep
// the two-system release path below responsible for placing a package.
export function prepareLocalService(source, destination, system) {
    const build = prepare(source, destination, [system]);
    return {
        project: build.project,
        pack: messages => packLibrary(build, messages),
    };
}

export function prepareService(source, destination) {
    const build = prepare(source, destination, systems);
    return {
        project: build.project,
        stageSystem: messages => stageSystem(build, messages),
        stageService(messages, otherSystems) {
            const product = packLibrary(build, messages, otherSystems);
            return place(resolve(product.directory));
        },
    };
}
