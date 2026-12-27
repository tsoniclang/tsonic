import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { attrClass, attrDeprecated, attrField, attrRecord } from "@program/rows/attributes";
import type { Entry } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import type { ModuleId, ModuleKey } from "@source/project";
import { type borrow, Error, move, type owned, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import { type ModuleMembers, type Reach, ReachedModules } from "@program/targets/reach";

// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    readonly stem: string;
    readonly types: string;
    readonly path: string;
    readonly members: ModuleMembers;
    notes: Uint32Vector;

    constructor(module: ModuleId, position: uint32, members: owned<ModuleMembers>) {
        this.module = module;
        this.stem = concat("module", decimal(position));
        this.path = concat(this.stem, ".mjs");
        this.types = concat(this.stem, ".d.ts");
        this.members = move(members);
        this.notes = new Uint32Vector(0xffff_ffff);
    }
}

// The modules of the program that become a file, in their order.
export class OutputModules {
    private rows: List<OutputModule>;
    // By module: the position of its file plus one.
    private positions: Uint32Vector;

    constructor(program: Program, publications: List<Entry>, reach: Reach) {
        const count = program.rows.modules.count();
        this.rows = createList<OutputModule>();
        this.positions = zeros(count);
        let groups = new ReachedModules(program, reach);
        for (let position: uint32 = 0; position < rowCount(publications); position += 1) {
            groups.include(rowAt(publications, position).root);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const members = groups.take(position);
            if (members === null) continue;
            const file = rowCount(this.rows);
            appendRow(this.rows, new OutputModule(new Id<ModuleKey>(position), file, move(members)));
            this.positions.replace(position, file + 1);
        }
        for (let index: uint32 = 0; index < program.attributes.count(); index += 1) {
            const row = program.attributes.at(index);
            if (row.core === null || !row.core.same(attrDeprecated)) continue;
            if (!row.place.same(attrClass) && !row.place.same(attrRecord) && !row.place.same(attrField)) continue;
            const file = this.positions.at(program.site(row.subject).module.position);
            if (file !== 0) editRow(this.rows, file - 1).notes.append(index);
        }
    }

    count(): uint32 { return rowCount(this.rows); }
    at(file: uint32): borrow<OutputModule, this> { return rowAt(this.rows, file); }

    position(module: ModuleId): uint32 {
        const position = this.positions.at(module.position);
        if (position === 0) throw new Error("A module without output");
        return position - 1;
    }

    path(module: ModuleId): string { return this.at(this.position(module)).path; }
}
