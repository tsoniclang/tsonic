import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey } from "@core/storage/key";
import { type borrow, Error, move, type owned, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { folders, pathOf } from "./qualification.js";
import { type Attribute, attrDeprecated, attrField, attrRecord } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import { type ModuleMembers, type Reach, ReachedModules } from "@program/targets/reach";
import type { ModuleId, ModuleKey } from "@source/project";
import { concat, decimal } from "../platform/format.js";
import type { OutputStructs } from "./structs.js";


// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    // The names of the folders and of the file, with points between them.
    readonly path: string;
    readonly members: ModuleMembers;
    closures: IdList<ClosureKey>;
    aliases: IdList<Attribute>;

    constructor(module: ModuleId, path: string, members: owned<ModuleMembers>) {
        this.module = module;
        this.path = path;
        this.members = move(members);
        this.closures = new IdList<ClosureKey>();
        this.aliases = new IdList<Attribute>();
    }
}

// The modules of the program that become a file. A constructor belongs to its struct, in their order.
export class OutputModules {
    private rows: List<OutputModule>;
    // By module: the position of its file plus one.
    private positions: Uint32Vector;

    constructor(program: Program, reach: Reach, structs: OutputStructs) {
        const count = program.rows.modules.count();
        this.rows = createList<OutputModule>();
        this.positions = zeros(count);
        let groups = new ReachedModules(program, reach);
        for (let position: uint32 = 0; position < structs.count(); position += 1) {
            const module = structs.row(position).module;
            if (module !== null) groups.include(module);
        }
        // A structural alias has no generated type of its own. Keep its messages with the source module.
        let aliases = new IdList<Attribute>();
        for (let i: uint32 = 0; i < program.attributes.count(); i += 1) {
            const row = program.attributes.at(i);
            const marker = row.core;
            if (marker === null || !marker.same(attrDeprecated)) continue;
            if (!row.place.same(attrRecord) && !(row.place.same(attrField) && row.member !== "")) continue;
            groups.include(program.site(row.subject).module);
            aliases.append(new Id<Attribute>(i));
        }
        // A file cannot have the name of a folder beside it.
        let known = new TextIndex(0xffff_fff0);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (!groups.has(position)) continue;
            const row = program.rows.modules.at(new Id<ModuleKey>(position));
            folders(known, pathOf(row.packageInstance, row.name));
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const members = groups.take(position);
            if (members === null) continue;
            const id = new Id<ModuleKey>(position);
            const row = program.rows.modules.at(id);
            const file = rowCount(this.rows);
            const path = freePath(known, pathOf(row.packageInstance, row.name));
            appendRow(this.rows, new OutputModule(id, path, move(members)));
            this.positions.replace(position, file + 1);
        }
        for (let i: uint32 = 0; i < aliases.count(); i += 1) {
            const id = aliases.at(i);
            const file = this.position(program.site(program.attributes.at(id.position).subject).module);
            editRow(this.rows, file).aliases.append(id);
        }
        for (let position: uint32 = 0; position < reach.bodies.count(); position += 1) {
            const body = reach.bodies.at(position);
            if (body < reach.instances.count()) continue;
            const file = this.position(reach.homes.at(position));
            editRow(this.rows, file).closures.append(new Id<ClosureKey>(body - reach.instances.count()));
        }
    }

    count(): uint32 { return rowCount(this.rows); }
    at(file: uint32): borrow<OutputModule, this> { return rowAt(this.rows, file); }

    private position(module: ModuleId): uint32 {
        const position = this.positions.at(module.position);
        if (position === 0) throw new Error("A module without output");
        return position - 1;
    }

    path(module: ModuleId): string { return this.at(this.position(module)).path; }
}

function freePath(known: mut<TextIndex>, wanted: string): string {
    let path = wanted;
    for (let number: uint32 = 1; known.lookup(path) !== null; number += 1) path = concat(concat(wanted, "_"), decimal(number));
    known.intern(path);
    return path;
}
