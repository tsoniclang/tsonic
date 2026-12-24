import type { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { type borrow, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, type List } from "../platform/list.js";
import type { ModuleList } from "../syntax/declaration.js";
import type { ParsedFile, SyntaxFile } from "../syntax/file.js";
import { Ambients } from "./ambient.js";
import type { Outline } from "./outline.js";

export type ModuleTarget = Id<SyntaxFile> | null;

// The files of the roots, and the file behind each import, or null if the import has a finding. The files have the order
// of their keys.
export class Closure {
    roots: Uint32Vector;
    ambients: Ambients;
    private rows: List<List<ModuleTarget>>;
    // For each file, what its headers use. Null for a module of the program.
    private outlines: List<Outline | null>;

    constructor() {
        this.roots = new Uint32Vector(0xffff_ffff);
        this.ambients = new Ambients();
        this.rows = createList<List<ModuleTarget>>();
        this.outlines = createList<Outline | null>();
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

    target(file: uint32, edge: uint32): ModuleTarget { return rowAt(rowAt(this.rows, file), edge); }

    // The imports of a file, and then the ambient modules, because a file can pass on one of their names.
    edge(file: uint32, position: uint32, unit: ParsedFile): ModuleTarget {
        const count = unit.pathCount();
        if (position < count) return this.target(file, position);
        const ambient = this.ambients.among(position - count, file, unit.unit().key());
        return ambient === null ? null : ambient.module;
    }
}
