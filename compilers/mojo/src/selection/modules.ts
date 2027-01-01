import { Spelling } from "./spelling.js";
import { OrderedPositions } from "@base/order/order";
import { concat } from "../platform/format.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { TextIndex } from "@base/text/text-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey, InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { type borrow, Error, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { folders, pathOf } from "./qualification.js";
import { type Attribute, attrDeprecated, attrField, attrRecord } from "@program/rows/attributes";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId, ModuleKey } from "@source/project";
import { numberedName } from "@base/text/digits";
import type { OutputStructs } from "./structs.js";

// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    // The names of the folders and of the file, with points between them.
    readonly path: string;
    functions: IdList<InstanceKey>;
    constants: IdList<ModuleConstantKey>;
    closures: IdList<ClosureKey>;
    aliases: IdList<Attribute>;

    constructor(module: ModuleId, path: string) {
        this.module = module;
        this.path = path;
        this.functions = new IdList<InstanceKey>();
        this.constants = new IdList<ModuleConstantKey>();
        this.closures = new IdList<ClosureKey>();
        this.aliases = new IdList<Attribute>();
    }
}

// The modules of the program that become a file. A constructor belongs to its struct, in their order.
export class OutputModules {
    private rows: List<OutputModule>;
    // By module: the position of its file plus one.
    private positions: Uint32Vector;

    constructor(program: Program, order: OutputOrder, structs: OutputStructs) {
        const count = program.modules();
        this.rows = createList<OutputModule>();
        this.positions = zeros(count);
        let groups = zeros(count);
        for (let i: uint32 = 0; i < order.homes.count(); i += 1) {
            groups.replace(order.homes.at(i).position, 1);
        }
        for (let i: uint32 = 0; i < order.constants.count(); i += 1) {
            if (order.constants.at(i) !== 0) {
                groups.replace(program.constant(new Id<ModuleConstantKey>(i)).module.position, 1);
            }
        }
        for (let position: uint32 = 0; position < structs.count(); position += 1) {
            const module = structs.row(position).module;
            if (module !== null) {
                groups.replace(module.position, 1);
            }
        }
        // A structural alias has no generated type of its own. Keep its messages with the source module.
        let aliases = new IdList<Attribute>();
        for (let i: uint32 = 0; i < rowCount(order.selection.facts.attributes); i += 1) {
            const id = rowAt(order.selection.facts.attributes, i);
            const row = program.attributes.at(id);
            const marker = row.core;
            if (marker === null || !marker.same(attrDeprecated)) {
                continue;
            }
            if (!row.place.same(attrRecord) && !(row.place.same(attrField) && row.member !== "")) {
                continue;
            }
            groups.replace(program.site(row.subject).module.position, 1);
            aliases.append(new Id<Attribute>(id));
        }
        // A file cannot have the name of a folder beside it.
        let known = new TextIndex(0xffff_fff0);
        let authored = new TextIndex(0xffff_fff0);
        let ready = new TextIndex(0xffff_fff0);
        const exact = new Spelling(false);
        for (let position: uint32 = 0; position < count; position += 1) {
            if (groups.at(position) === 0) {
                continue;
            }
            const id = new Id<ModuleKey>(position);
            const source = order.selection.facts.names.path(id);
            const wanted = pathOf(source, order.spelling);
            if (wanted === pathOf(source, exact)) {
                ready.intern(wanted);
            }
            folders(known, wanted);
            authored.intern(wanted);
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (groups.at(position) === 0) {
                continue;
            }
            const id = new Id<ModuleKey>(position);
            const file = rowCount(this.rows);
            const source = order.selection.facts.names.path(id);
            const wanted = pathOf(source, order.spelling);
            const reserved = ready.lookup(wanted) !== null && wanted !== pathOf(source, exact);
            const path = freePath(known, authored, wanted, order.spelling.enabled, reserved);
            appendRow(this.rows, new OutputModule(id, path));
            this.positions.replace(position, file + 1);
        }
        for (let i: uint32 = 0; i < aliases.count(); i += 1) {
            const id = aliases.at(i);
            const file = this.position(program.site(program.attributes.at(id.position).subject).module);
            editRow(this.rows, file).aliases.append(id);
        }
        this.members(program, order);
    }

    private members(this: mut<OutputModules>, program: Program, order: OutputOrder): void {
        for (let i: uint32 = 0; i < program.instances(); i += 1) {
            if (!order.selection.facts.index.body(i)) {
                continue;
            }
            const id = new Id<InstanceKey>(i);
            const file = this.position(program.instance(id).module);
            editRow(this.rows, file).functions.append(id);
        }
        for (let i: uint32 = 0; i < order.constants.count(); i += 1) {
            if (order.constants.at(i) === 0) {
                continue;
            }
            const id = new Id<ModuleConstantKey>(i);
            const file = this.position(program.constant(id).module);
            editRow(this.rows, file).constants.append(id);
        }
        for (let position: uint32 = 0; position < order.bodies.count(); position += 1) {
            const body = order.bodies.at(position);
            if (body < program.instances()) {
                continue;
            }
            const file = this.position(order.homes.at(position));
            editRow(this.rows, file).closures.append(new Id<ClosureKey>(body - program.instances()));
        }
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(file: uint32): borrow<OutputModule, this> {
        return rowAt(this.rows, file);
    }

    private position(module: ModuleId): uint32 {
        const position = this.positions.at(module.position);
        if (position === 0) {
            throw new Error("A module without output");
        }
        return position - 1;
    }

    path(module: ModuleId): string {
        return this.at(this.position(module)).path;
    }
}

function freePath(
    known: mut<TextIndex>,
    authored: TextIndex,
    wanted: string,
    styled: boolean,
    reserved: boolean,
): string {
    if (!reserved && known.lookup(wanted) === null) {
        known.intern(wanted);
        return wanted;
    }
    const module = concat(wanted, styled ? "_module" : "Module");
    let path = module;
    if (known.lookup(path) !== null || authored.lookup(path) !== null) {
        path = concat(wanted, styled ? "_file" : "File");
    }
    for (let number: uint32 = 1; known.lookup(path) !== null || authored.lookup(path) !== null; number += 1) {
        path = numberedName(module, number);
    }
    known.intern(path);
    return path;
}

export function sourceOrder(positions: Uint32Vector): OrderedPositions {
    return new OrderedPositions(positions.count(), (a, b) => {
        const first = positions.at(a);
        const second = positions.at(b);
        return first === second ? 0 : first < second ? -1 : 1;
    });
}
