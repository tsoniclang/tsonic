// The libraries and settings of a project. Each library is installed from its folder in this repository.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { importsOf } from "./expected.mjs";

export const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const read = path => JSON.parse(readFileSync(path, "utf8"));

// The entries that `tsonic new` writes.
export const standard = {
    autoImport: ["lang:defaults", "common:prelude"],
    slash: { module: "common:pattern", export: "literal" },
};

const folders = target => [
    "common",
    "platform/" + target,
    "modules/js/" + (target === "js" ? "js" : "native"),
    "modules/node/" + (target === "js" ? "js" : "native"),
    "packages/gpu",
    "packages/json",
    "packages/memory",
    "packages/pointers",
    "packages/simd",
];

export function librariesFor(target) {
    const places = folders(target).map(folder => join(root, "libs", folder));
    // The generated service of C# and Mojo is a build product. Name its folder for programs that need it.
    if (process.env.TSONIC_SERVICE) {
        places.push(process.env.TSONIC_SERVICE);
    }
    return places.map(source => {
        const { name, version, files } = read(join(source, "package.json"));
        const settings = read(join(source, "tsonic.json"));
        const targets = Array.isArray(settings.targets) ? settings.targets : Object.keys(settings.targets);
        return { name, version, files, source, prefix: settings.name, made: targets.includes(target) };
    });
}

// The first import of a library that is not made for the target.
export function unavailable(example, libraries) {
    const covers = (prefix, name) =>
        prefix.endsWith(":") ? name.startsWith(prefix) : name === prefix || name.startsWith(prefix + "/");
    for (const [file, { code }] of example.sources) {
        const names = file.endsWith(".ts") ? importsOf(code) : [];
        const found = names.find(name => libraries.some(({ prefix, made }) => !made && covers(prefix, name)));
        if (found !== undefined) {
            return found;
        }
    }
    return null;
}

// Writes node_modules and, unless the example shows its own, a package.json that names every library.
export function install(folder, libraries, wrapper) {
    for (const { name, source, files } of libraries) {
        const place = join(folder, "node_modules", name);
        mkdirSync(place, { recursive: true });
        for (const file of ["package.json", ...files]) {
            if (existsSync(join(source, file))) {
                cpSync(join(source, file), join(place, file), { recursive: true });
            }
        }
    }
    // The command finds the driver of a program through its own package.
    const common = libraries.find(({ prefix }) => prefix === "common:");
    const place = join(folder, "node_modules", wrapper);
    mkdirSync(place, { recursive: true });
    const { version } = common;
    writeFileSync(
        join(place, "package.json"),
        JSON.stringify({ name: wrapper, version, dependencies: { [common.name]: version } }),
    );
    if (!existsSync(join(folder, "package.json"))) {
        const dependencies = Object.fromEntries(libraries.map(({ name, version }) => [name, version]));
        writeFileSync(join(folder, "package.json"), JSON.stringify({ private: true, type: "module", dependencies }));
    }
}
