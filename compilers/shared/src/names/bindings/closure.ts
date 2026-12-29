import type { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type borrow, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import type { ModuleList } from "../../syntax/nodes/declaration.js";
import type { ParsedFile, SyntaxFile } from "../../syntax/events/file.js";
import { Ambients, type SlashModule } from "./ambient.js";
import { CoreCatalog } from "../declarations/core.js";
import type { Outline } from "../declarations/outline.js";

export type ModuleTarget = Id<SyntaxFile> | null;

// A name that a file has only from `export * from`. `source` is the file that exports it itself, and `site` the statement.
export class Passed implements ImplicitlyCopyable {
    readonly word: uint32;
    readonly source: uint32;
    readonly site: uint32;
    readonly typeOnly: boolean;

    constructor(word: uint32, source: uint32, site: uint32, typeOnly: boolean) {
        this.word = word;
        this.source = source;
        this.site = site;
        this.typeOnly = typeOnly;
    }
}

// The files of the roots, and the file behind each import, or null if the import has a finding. The files have the order
// of their keys.
export class Closure {
    // The catalog used to build the language modules passes to binding once.
    private catalog: List<CoreCatalog>;
    roots: Uint32Vector;
    ambients: Ambients;
    slashes: List<SlashModule>;
    private rows: List<List<ModuleTarget>>;
    // For each file, what its headers use. Null for a module of the program.
    private outlines: List<Outline | null>;
    // The names from `export * from`, and for each file its first one and whether names are missing. Empty without such a statement.
    private passed: List<Passed>;
    private firsts: Uint32Vector;
    private broken: Uint32Vector;

    constructor() {
        this.catalog = createList<CoreCatalog>();
        appendRow(this.catalog, new CoreCatalog());
        this.roots = new Uint32Vector(0xffff_ffff);
        this.ambients = new Ambients();
        this.slashes = createList<SlashModule>();
        this.rows = createList<List<ModuleTarget>>();
        this.outlines = createList<Outline | null>();
        this.passed = createList<Passed>();
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.broken = new Uint32Vector(0xffff_ffff);
    }

    core(): borrow<CoreCatalog, this> {
        return rowAt(this.catalog, 0);
    }
    takeCore(this: mut<Closure>): CoreCatalog {
        return popRow(this.catalog);
    }

    // The files come in their order, and each one before its names.
    beginPassed(this: mut<Closure>, broken: boolean): void {
        this.firsts.append(rowCount(this.passed));
        this.broken.append(broken ? 1 : 0);
    }

    pass(this: mut<Closure>, row: Passed): void {
        appendRow(this.passed, row);
    }
    firstPassed(file: uint32): uint32 {
        return file < this.firsts.count() ? this.firsts.at(file) : rowCount(this.passed);
    }
    passedAt(position: uint32): Passed {
        return rowAt(this.passed, position);
    }

    // Whether a finding at such a statement says why names of the file can be missing.
    unsure(file: uint32): boolean {
        return file < this.broken.count() && this.broken.at(file) !== 0;
    }

    add(this: mut<Closure>, row: owned<List<ModuleTarget>>, outline: owned<Outline | null>): void {
        appendRow(this.rows, move(row));
        appendRow<Outline | null>(this.outlines, move(outline));
    }

    // A file for all targets can have an import that only its bodies use.
    follows(file: ParsedFile, position: uint32, list: ModuleList, link: uint32): boolean {
        const outline: borrow<Outline | null> = rowAt(this.outlines, position);
        return outline === null || outline.follows(file, list, link);
    }

    target(file: uint32, edge: uint32): ModuleTarget {
        return rowAt(rowAt(this.rows, file), edge);
    }

    // The imports of a file, and then the ambient modules, because a file can pass on one of their names.
    edge(file: uint32, position: uint32, unit: ParsedFile): ModuleTarget {
        const count = unit.pathCount();
        if (position < count) {
            return this.target(file, position);
        }
        const ambient = this.ambients.among(position - count, file, unit.unit().key());
        return ambient === null ? null : ambient.module;
    }
}
