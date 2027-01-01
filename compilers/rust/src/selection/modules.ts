import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey } from "@core/storage/key";
import { Error, is, move, type borrow, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/publication/select";
import type { ModuleId } from "@source/project";
import type { Families } from "../layout/definitions.js";
import type { TypeId } from "@types/rows/type-rows";
import { findUnits, sliceUnits, startsAt, unitLength } from "@platform/strings";
import type { Link } from "./links.js";
import type { RustOptions } from "./options.js";
import type { OutputStructs } from "./structs.js";
import type { Selected } from "./exports.js";
import { RustNames, moduleWord } from "./names.js";
import { concat } from "../platform/format.js";

import {
    Module,
    type NativeAlias,
    type StaticValue,
    type Struct,
    type StructEnd,
    type Trait,
    type SliceView,
} from "../tree/item.js";
import { TextIndex } from "@base/text/text-index";

export class OutputModule {
    readonly id: ModuleId;
    declarations: List<Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue>;
    path: string;
    name: string;
    parent: uint32 | null;
    relative: Module | null;
    children: List<Module>;
    functions: IdList<InstanceKey>;
    arrows: IdList<ClosureKey>;

    constructor(id: ModuleId, name: owned<string>, path: owned<string>) {
        this.declarations = createList<Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue>();
        this.parent = null;
        this.relative = null;
        this.children = createList<Module>();
        this.path = path;
        this.name = name;
        this.id = id;
        this.arrows = new IdList<ClosureKey>();
        this.functions = new IdList<InstanceKey>();
    }
}

// Only a unique entry package can omit its package directory. With several
// roots the package component is necessary even for their public modules.
function entryPackage(program: Program, selection: Selection): string | null {
    const main = program.main;
    if (main !== null) {
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const id = row.subject;
            if (row.reason === "Code" && is<Id<InstanceKey>>(id) && id.same(main)) {
                return program.module(row.home).packageInstance;
            }
        }
        return null;
    }
    let found: string | null = null;
    for (let i: uint32 = 0; i < rowCount(selection.facts.entries); i += 1) {
        const current = program.module(rowAt(selection.facts.entries, i).root).packageInstance;
        if (found !== null && current !== found) {
            return null;
        }
        found = current;
    }
    return found;
}

function child(scope: string, word: string): string {
    return scope === "" ? word : concat(scope, concat("::", word));
}

class Folders {
    private readonly styleNames: boolean;
    private seen: TextIndex;
    private scopes: List<string>;

    constructor(styleNames: boolean) {
        this.styleNames = styleNames;
        this.seen = new TextIndex(0xffff_fff0);
        this.scopes = createList<string>();
    }

    directory(path: string): string | null {
        const index = this.seen.lookup(path);
        return index === null ? null : rowAt(this.scopes, index);
    }

    // Directory identity is the logical path, not the escaped Rust identifier.
    reserve(this: mut<Folders>, file: mut<OutputModule>, start: uint32, words: mut<RustNames>, prefix: string): void {
        let at = start;
        let scope = "";
        const path: borrow<string> = file.path;
        for (;;) {
            const slash = findUnits(path, "/", at);
            if (slash === null) {
                const leaf = sliceUnits(path, at, unitLength(path)) ?? path;
                words.reserve(scope, leaf);
                file.name = scope;
                return;
            }
            const key = sliceUnits(path, 0, slash) ?? path;
            const index = this.seen.intern(key);
            if (index === null) {
                throw new Error("Rust module path limit");
            }
            if (index === rowCount(this.scopes)) {
                const part = sliceUnits(path, at, slash) ?? path;
                const word = words.moduleName(scope, part, true, prefix, this.styleNames);
                appendRow(this.scopes, child(scope, word));
            }
            scope = rowAt(this.scopes, index);
            at = slash + 1;
        }
    }
}

function leaf(path: string): string {
    let start: uint32 = 0;
    for (;;) {
        const end = findUnits(path, "/", start);
        if (end === null) {
            return sliceUnits(path, start, unitLength(path)) ?? path;
        }
        start = end + 1;
    }
}

// Crate-relative identifiers already carry the collision decision. Strip
// Rust syntax and the embedding prefix when mapping them to file components.
function physical(path: string, start: uint32, name: string, options: RustOptions): string {
    let result = "";
    let at: uint32 = 0;
    while (at < start) {
        const slash = findUnits(path, "/", at);
        if (slash === null) {
            throw new Error("Missing Rust package directory");
        }
        result = concat(result, concat(moduleWord(sliceUnits(path, at, slash) ?? path, options.styleNames), "/"));
        at = slash + 1;
    }
    at = 0;
    for (;;) {
        const end = findUnits(name, "::", at);
        const skip: uint32 = startsAt(name, at, "r#") ? 2 : unitLength(options.modulePrefix);
        result = concat(result, sliceUnits(name, at + skip, end ?? unitLength(name)) ?? name);
        if (end === null) {
            return result;
        }
        result = concat(result, "/");
        at = end + 2;
    }
}

// Only a path with a child occupies a module. A free function lives in the value namespace.
function occupyRoot(words: mut<RustNames>, path: string | null): void {
    if (path === null) {
        return;
    }
    let start: uint32 = startsAt(path, 0, "crate::") ? 7 : 0;
    if (startsAt(path, start, "r#")) {
        start += 2;
    }
    const end = findUnits(path, "::", start);
    if (end !== null && end > start) {
        words.occupy("", sliceUnits(path, start, end) ?? path);
    }
}

export function rootNames(aliases: List<string>, structs: OutputStructs, links: List<Link | null>): RustNames {
    let words = new RustNames();
    words.occupy("", "core");
    words.occupy("", "std");
    words.occupy("", "tsonic_types");
    words.occupy("", "tsonic_runtime");
    if (structs.exposed !== 0 || structs.sequences.count() !== 0) {
        words.occupy("", "types");
    }
    for (let i: uint32 = 0; i < rowCount(aliases); i += 1) {
        occupyRoot(words, rowAt(aliases, i));
    }
    for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
        occupyRoot(words, structs.path(i));
    }
    for (let i: uint32 = 0; i < rowCount(links); i += 1) {
        const row = rowAt(links, i);
        if (row === null) {
            continue;
        }
        occupyRoot(words, row.path);
        occupyRoot(words, row.close);
        occupyRoot(words, row.completion);
    }
    return move(words);
}

// A file can also be a parent module. Name each child only in the
// nearest such file, using the directory containing that file as its base.
function attachChildren(files: mut<List<OutputModule>>): void {
    let scopes = new TextIndex(0xffff_fff0);
    for (let i: uint32 = 0; i < rowCount(files); i += 1) {
        const index = scopes.intern(rowAt(files, i).name);
        if (index === null || index !== i) {
            throw new Error("Duplicate Rust file module");
        }
    }
    for (let i: uint32 = 0; i < rowCount(files); i += 1) {
        const name: borrow<string> = rowAt(files, i).name;
        let parent: uint32 | null = null;
        let offset: uint32 = 0;
        let cursor: uint32 = 0;
        for (;;) {
            const end = findUnits(name, "::", cursor);
            if (end === null) {
                break;
            }
            const scope = scopes.lookup(sliceUnits(name, 0, end) ?? "");
            cursor = end + 2;
            if (scope !== null) {
                parent = scope;
                offset = cursor;
            }
        }
        if (parent === null) {
            continue;
        }
        const owner: borrow<string> = rowAt(files, parent).path;
        const file: borrow<string> = rowAt(files, i).path;
        const base = unitLength(owner) - unitLength(leaf(owner));
        const relative = sliceUnits(file, base, unitLength(file)) ?? file;
        const part = sliceUnits(name, offset, unitLength(name)) ?? name;
        editRow(files, i).parent = parent;
        editRow(files, i).relative = new Module(part, relative);
    }
}

export class OutputModules {
    readonly styleNames: boolean;
    files: List<OutputModule>;
    private positions: Uint32Vector;

    constructor(program: Program, output: Selected, families: Families, roots: owned<RustNames>, options: RustOptions) {
        const selection: borrow<Selection> = output.selection;
        const structs: borrow<OutputStructs> = output.structs;
        const prefix = options.modulePrefix;
        this.styleNames = options.styleNames;
        this.files = createList<OutputModule>();
        this.positions = zeros(program.modules());
        let words = move(roots);
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            if (row.reason === "Constant") {
                this.include(row.home, selection);
                continue;
            }
            if (row.reason !== "Code") {
                continue;
            }
            const id = row.subject;
            const home = row.home;
            this.include(home, selection);
            const index = this.positions.at(home.position) - 1;
            if (is<Id<InstanceKey>>(id)) {
                editRow(this.files, index).functions.append(id);
            } else if (is<Id<ClosureKey>>(id)) {
                editRow(this.files, index).arrows.append(id);
            }
        }
        for (let i: uint32 = 0; i < structs.types.count(); i += 1) {
            const type = structs.types.at(i);
            const home = definitionHome(program, selection, families, type);
            if (home !== null) {
                this.include(home, selection);
            }
            const alias = selection.facts.names.home(type);
            if (
                alias !== null &&
                families.applied(type) &&
                selection.facts.names.applicationAlias(type, alias) !== null
            ) {
                this.include(alias, selection);
            }
        }
        let folders = new Folders(options.styleNames);
        const root = entryPackage(program, selection);
        let starts = zeros(rowCount(this.files));
        for (let i: uint32 = 0; i < rowCount(this.files); i += 1) {
            const file = rowAt(this.files, i);
            let start: uint32 = 0;
            if (
                root !== null &&
                program.module(file.id).packageInstance === root &&
                !program.module(file.id).language()
            ) {
                const length = unitLength(program.module(file.id).name);
                const suffix: uint32 = length >= 3 && startsAt(program.module(file.id).name, length - 3, ".ts") ? 3 : 0;
                const relative = length - suffix;
                if (relative < unitLength(file.path)) {
                    start = unitLength(file.path) - relative;
                }
            }
            starts.replace(i, start);
            folders.reserve(editRow(this.files, i), start, words, prefix);
        }
        let taken = new TextIndex(0xffff_fff0);
        for (let i: uint32 = 0; i < rowCount(this.files); i += 1) {
            const scope: borrow<string> = rowAt(this.files, i).name;
            const stem: borrow<string> = rowAt(this.files, i).path;
            const directory = folders.directory(stem);
            const name =
                directory ?? child(scope, words.moduleName(scope, leaf(stem), false, prefix, options.styleNames));
            let path = physical(stem, starts.at(i), name, options);
            while (taken.lookup(path) !== null) {
                path = concat(path, options.styleNames ? "_module" : "Module");
            }
            taken.intern(path);
            editRow(this.files, i).path = concat(path, ".rs");
            editRow(this.files, i).name = name;
        }
        attachChildren(this.files);
    }

    private include(this: mut<OutputModules>, id: ModuleId, selection: Selection): void {
        if (this.positions.at(id.position) !== 0) {
            return;
        }
        const path = selection.facts.names.path(id);
        appendRow(this.files, new OutputModule(id, "", path));
        this.positions.replace(id.position, rowCount(this.files));
    }

    declare(
        this: mut<OutputModules>,
        id: ModuleId,
        row: Struct | StructEnd | NativeAlias | Trait | SliceView | StaticValue,
    ): void {
        const position = this.positions.at(id.position) - 1;
        appendRow(editRow(this.files, position).declarations, row);
    }

    name(id: ModuleId): borrow<string, this> {
        return rowAt(this.files, this.positions.at(id.position) - 1).name;
    }
}

export function definitionHome(
    program: Program,
    selection: Selection,
    families: Families,
    type: TypeId,
): ModuleId | null {
    if (families.applied(type)) {
        const nominal = program.classLayout(type);
        if (nominal !== null) {
            return program.site(nominal.origin).module;
        }
        const record = families.source.record(type);
        if (record !== null) {
            const origin = record.origin;
            if (origin !== null) {
                return program.site(origin).module;
            }
        }
        const view = program.interfaceLayout(type);
        if (view !== null) {
            return program.site(view.origin).module;
        }
    }
    return selection.facts.names.home(type);
}
