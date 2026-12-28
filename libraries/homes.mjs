import { isBuiltin } from "node:module";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import ts from "typescript";
import { instanceOf, packageOf, placeOf, typeOf } from "./package.mjs";
import { nameOf, plainSymbol } from "./program.mjs";

function moduleName(folder, file) {
    const name = relative(folder, file).replaceAll("\\", "/");
    const builtin = /^node-types\/(.+)\.d\.ts$/.exec(name);
    return builtin && isBuiltin(builtin[1]) ? "node:" + builtin[1] : name;
}

export const digest = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32);

// The state of a package: its description and the files with types that were read.
export function contentOf({ folder, files, sources = [] }) {
    const manifest = join(folder, "package.json"), hash = createHash("sha256");
    if (existsSync(manifest)) hash.update(readFileSync(manifest));
    for (const path of files) hash.update("\0" + path + "\0").update(readFileSync(join(folder, path)));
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
    #program;
    #checker;
    #folder;
    // The files of libraries by their real path.
    #files;
    #packages = new Map();
    #roots;
    #sources;
    #modules = new Map();
    #types = new Map();
    #names = new Map();

    constructor(program, checker, folder, libraries) {
        this.#sources = libraries.filter(row => row.source);
        this.#roots = [...new Set(this.#sources.map(row => realpathSync(row.from)))].sort((a, b) => b.length - a.length);
        this.#program = program;
        this.#checker = checker;
        this.#folder = realpathSync(folder);
        const own = new Set(program.getRootFileNames());
        this.#files = new Map(program.getSourceFiles().filter(file => !own.has(file.fileName) && !program.isSourceFileDefaultLibrary(file))
            .map(file => [realpathSync(file.fileName), file]));
    }

    #owner(path) {
        const owner = packageOf(path);
        const root = this.#roots.find(folder => inside(folder, path));
        if (!root || (owner && inside(root, owner.folder))) return owner;
        return { folder: root, name: "application", version: "0.0.0" };
    }

    #package(file) {
        if (this.#program.isSourceFileDefaultLibrary(file)) return { name: "javascript", version: ts.version, place: "", folder: null };
        const path = realpathSync(file.fileName), owner = this.#owner(path);
        if (owner === null) throw new Error("The types in " + path + " belong to no package.");
        const directory = relative(owner.folder, path).replaceAll("\\", "/").startsWith("node-types/")
            ? join(owner.folder, "node-types") : owner.folder;
        const place = placeOf(directory, this.#folder);
        const known = this.#packages.get(directory) ?? { name: owner.name, version: owner.version, place, folder: owner.folder };
        this.#packages.set(directory, known);
        return known;
    }

    // Where the state of a package comes from. The types of JavaScript itself are a part of this compiler.
    #origin({ folder }) {
        if (folder === null) return null;
        const files = [...this.#files.keys()].filter(path => this.#owner(path)?.folder === folder);
        const sources = this.#sources.filter(row => files.includes(row.types)).map(row => relative(folder, row.runtime));
        return { folder, files: files.sort().map(path => relative(folder, path)), sources: [...new Set(sources)].sort() };
    }

    module(owner, name) {
        const instance = instanceOf(owner), key = instance + "|" + name;
        let row = this.#modules.get(key);
        if (row === undefined) {
            if (owner.origin === undefined) {
                owner.origin = this.#origin(owner);
                owner.content = owner.origin === null ? owner.version : contentOf(owner.origin);
            }
            row = { key, instance, module: name, native: name.startsWith("node:") || name === "global" ? name : owner.name + "/" + name, content: owner.content, origin: owner.origin };
            this.#modules.set(key, row);
        }
        return row;
    }

    // The module of a library that a program imports. It is also the home of what its file declares.
    ofLibrary(library) {
        const owner = this.#package(this.#files.get(library.types));
        return this.module(owner, library.native.startsWith("node:") ? library.native : relative(owner.folder, library.types).replaceAll("\\", "/"));
    }

    // The module where a symbol is declared, and its name there with the namespaces around it.
    of(symbol) {
        const start = symbol.declarations[0], names = [nameOf(symbol) ?? "Default"];
        for (let node = start.parent; ; node = node.parent) {
            if (ts.isSourceFile(node)) {
                const owner = this.#package(node), own = ts.isExternalModule(node);
                return { home: this.module(owner, own ? moduleName(owner.folder, realpathSync(node.fileName)) : "global"), name: names.join("_"), native: names.join(".") };
            }
            if (!ts.isModuleDeclaration(node)) continue;
            const owner = this.#package(node.getSourceFile());
            if (node.flags & ts.NodeFlags.GlobalAugmentation) return { home: this.module(owner, "global"), name: names.join("_"), native: names.join(".") };
            if (ts.isStringLiteral(node.name)) return { home: this.module(owner, node.name.text), name: names.join("_"), native: names.join(".") };
            if (!this.#isWhole(node)) names.unshift(node.name.text);
        }
    }

    // A namespace that its module exports as a whole is the module.
    #isWhole(node) {
        let around = node.parent;
        while (!ts.isSourceFile(around) && !(ts.isModuleDeclaration(around) && ts.isStringLiteral(around.name))) around = around.parent;
        const whole = this.#checker.getSymbolAtLocation(ts.isSourceFile(around) ? around : around.name)?.exports?.get("export=");
        return whole !== undefined && plainSymbol(this.#checker, whole) === this.#checker.getSymbolAtLocation(node.name);
    }

    // One described type. A type that has only fields has two forms, and `object` is the one of the library.
    // Without a symbol the place gives the name. `choice` has the types of a class with type parameters.
    type(type, symbol, object, at, choice = null) {
        const token = choice ?? symbol ?? type, known = this.#types.get(token)?.get(object);
        if (known !== undefined) return known;
        const place = symbol === null ? at : this.of(symbol);
        const own = place.name + (choice?.behind ?? "") + (object && symbol !== null ? "_Object" : ""), same = place.home.key + "|" + own, count = (this.#names.get(same) ?? 0) + 1;
        this.#names.set(same, count);
        const name = own + (count === 1 ? "" : "_" + count);
        const native = choice === null || choice.behind === "" ? place.native ?? name : choice.text;
        // The number in the name of a choice depends on the order, and its key does not. `id` is what the ids of members contain.
        const key = choice === null ? digest(place.home.key, name) : digest(place.home.key, own, choice.key);
        const row = { key, id: choice === null ? name : key, home: place.home, name, native, type: choice?.type ?? type, object };
        if (!this.#types.has(token)) this.#types.set(token, new Map());
        this.#types.get(token).set(object, row);
        this.byKey.set(row.key, row);
        return row;
    }
}

// Inside of a text a type is its key. Each module writes its own name for it.
export const mark = row => "\u0001" + row.key + "\u0002";
export const marks = text => Array.from(text.matchAll(/\u0001(\w+)\u0002/g), found => found[1]);
export const unmark = (text, name) => text.replace(/\u0001(\w+)\u0002/g, (_, key) => name(key));
