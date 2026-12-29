import { isBuiltin } from "node:module";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { instanceOf, packageOf, placeOf, typeOf } from "./package.mjs";

function moduleName(folder, file) {
    const name = relative(folder, file).replaceAll("\\", "/");
    const builtin = /^node-types\/(.+)\.d\.ts$/.exec(name);
    return builtin && isBuiltin(builtin[1]) ? "node:" + builtin[1] : name;
}

export const digest = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);

// The state of a package: its description and the files with types that were read.
export function contentOf({ folder, files, sources = [] }) {
    const manifest = join(folder, "package.json"),
        hash = createHash("sha256");
    if (existsSync(manifest)) {
        hash.update(readFileSync(manifest));
    }
    for (const path of files) {
        hash.update("\0" + path + "\0").update(readFileSync(join(folder, path)));
    }
    for (const path of sources) {
        const file = join(folder, path);
        hash.update(JSON.stringify([path, typeOf(file)])).update(readFileSync(file));
    }
    return hash.digest("hex");
}

function inside(folder, path) {
    const local = relative(folder, path);
    return !isAbsolute(local) && local !== ".." && !local.startsWith(".." + sep);
}

// The modules that types belong to, and the types that are described.
export class Homes {
    byKey = new Map();
    #folder;
    // The files of libraries by their real path.
    #files;
    #packages = new Map();
    #roots;
    #sources;
    #modules = new Map();
    #types = new Map();
    #names = new Map();

    constructor(program, folder, libraries) {
        this.#sources = libraries.filter(row => row.source);
        this.#roots = [...new Set(this.#sources.map(row => realpathSync(row.from)))].sort(
            (a, b) => b.length - a.length,
        );
        this.#folder = realpathSync(folder);
        this.#files = new Map(program.getSourceFiles().map(file => [realpathSync(file.fileName), file]));
    }

    #owner(path) {
        const owner = packageOf(path);
        const root = this.#roots.find(folder => inside(folder, path));
        if (!root || (owner && inside(root, owner.folder))) {
            return owner;
        }
        return { folder: root, name: "application", version: "0.0.0" };
    }

    #package(file) {
        const path = realpathSync(file.fileName),
            owner = this.#owner(path);
        if (owner === null) {
            throw new Error("The types in " + path + " belong to no package.");
        }
        const directory = relative(owner.folder, path).replaceAll("\\", "/").startsWith("node-types/")
            ? join(owner.folder, "node-types")
            : owner.folder;
        const place = placeOf(directory, this.#folder);
        const known = this.#packages.get(directory) ?? {
            name: owner.name,
            version: owner.version,
            place,
            folder: owner.folder,
        };
        this.#packages.set(directory, known);
        return known;
    }

    // Where the state of a package comes from. The types of JavaScript itself are a part of this compiler.
    #origin({ folder }) {
        if (folder === null) {
            return null;
        }
        const files = [...this.#files.keys()].filter(path => this.#owner(path)?.folder === folder);
        const sources = this.#sources
            .filter(row => files.includes(row.types))
            .map(row => relative(folder, row.runtime));
        return {
            folder,
            files: files.sort().map(path => relative(folder, path)),
            sources: [...new Set(sources)].sort(),
        };
    }

    module(owner, name) {
        const instance = instanceOf(owner),
            key = instance + "|" + name;
        let row = this.#modules.get(key);
        if (row === undefined) {
            if (owner.origin === undefined) {
                owner.origin = this.#origin(owner);
                owner.content = owner.origin === null ? owner.version : contentOf(owner.origin);
            }
            row = {
                key,
                instance,
                module: name,
                native: name.startsWith("node:") || name === "global" ? name : owner.name + "/" + name,
                content: owner.content,
                origin: owner.origin,
            };
            this.#modules.set(key, row);
        }
        return row;
    }

    // The module of a library that a program imports. It is also the home of what its file declares.
    ofLibrary(library) {
        const owner = this.#package(this.#files.get(library.types));
        return this.module(
            owner,
            library.native.startsWith("node:")
                ? library.native
                : relative(owner.folder, library.types).replaceAll("\\", "/"),
        );
    }

    // A named declaration keeps its home through re-exports. An inline
    // record takes its name from the place where it was written.
    type(node, object, at) {
        const known = this.#types.get(node)?.get(object);
        if (known) {
            return known;
        }
        const owner = this.#package(node.getSourceFile());
        const home = node.name
            ? this.module(owner, moduleName(owner.folder, realpathSync(node.getSourceFile().fileName)))
            : at.home;
        const base = (node.name?.text ?? at.name) + (object && node.name ? "_Object" : "");
        const same = home.key + "|" + base,
            count = (this.#names.get(same) ?? 0) + 1;
        this.#names.set(same, count);
        const name = count === 1 ? base : base + "_" + count;
        const key = digest(home.key, name);
        const row = { key, id: name, home, name, native: node.name?.text ?? name, node };
        if (!this.#types.has(node)) {
            this.#types.set(node, new Map());
        }
        this.#types.get(node).set(object, row);
        this.byKey.set(key, row);
        return row;
    }
}

// Inside of a text a type is its key. Each module writes its own name for it.
export const mark = row => "\u0001" + row.key + "\u0002";
export const marks = text => Array.from(text.matchAll(/\u0001(\w+)\u0002/g), found => found[1]);
export const unmark = (text, name) => text.replace(/\u0001(\w+)\u0002/g, (_, key) => name(key));
