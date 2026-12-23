import type { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, type List } from "../platform/list.js";
import type { SyntaxFile } from "../syntax/file.js";
import type { StandardModule } from "./standard.js";

export type Destination = Id<SyntaxFile> | StandardModule;
export type ModuleTarget = Destination | null;

// The files of the roots, and the file behind each import, or null if the import has a finding. The files have the order
// of their keys.
export class Closure {
    roots: Uint32Vector;
    private rows: List<List<ModuleTarget>>;

    constructor() {
        this.roots = new Uint32Vector(0xffff_ffff);
        this.rows = createList<List<ModuleTarget>>();
    }

    add(this: mut<Closure>, row: owned<List<ModuleTarget>>): void { appendRow(this.rows, move(row)); }
    target(file: uint32, edge: uint32): ModuleTarget { return rowAt(rowAt(this.rows, file), edge); }
}
