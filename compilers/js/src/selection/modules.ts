import type { SelectedKernels } from "@program/targets/selection/demand";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { attrClass, attrDeprecated, attrField, attrRecord } from "@program/rows/attributes";
import { IdList } from "@base/identity/list";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Program } from "@program/rows/program";
import type { ModuleId, ModuleKey } from "@source/project";
import { type borrow, Error, is, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    readonly stem: string;
    readonly types: string;
    readonly path: string;
    functions: Uint32Vector;
    constants: IdList<ModuleConstantKey>;
    notes: Uint32Vector;

    constructor(module: ModuleId, position: uint32) {
        this.module = module;
        this.stem = concat("module", decimal(position));
        this.path = concat(this.stem, ".mjs");
        this.types = concat(this.stem, ".d.ts");
        this.functions = new Uint32Vector(0xffff_ffff);
        this.constants = new IdList<ModuleConstantKey>();
        this.notes = new Uint32Vector(0xffff_ffff);
    }
}

// The modules of the program that become a file, in their order.
export class OutputModules {
    private rows: List<OutputModule>;
    // By module: the position of its file plus one.
    private positions: Uint32Vector;

    constructor(program: Program, selection: Selection) {
        const count = program.modules();
        this.rows = createList<OutputModule>();
        this.positions = zeros(count);
        for (let i: uint32 = 0; i < rowCount(selection.facts.entries); i += 1) {
            this.positions.replace(rowAt(selection.facts.entries, i).root.position, 1);
        }
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const subject = row.subject;
            if (row.reason === "Code" && is<Id<InstanceKey>>(subject)) {
                this.positions.replace(program.instance(subject).module.position, 1);
            } else if (row.reason === "Constant" && is<Id<ModuleConstantKey>>(subject)) {
                this.positions.replace(program.constant(subject).module.position, 1);
            }
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (this.positions.at(position) === 0) {
                continue;
            }
            const file = rowCount(this.rows);
            appendRow(this.rows, new OutputModule(new Id<ModuleKey>(position), file));
            this.positions.replace(position, file + 1);
        }
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const subject = row.subject;
            if (row.reason === "Code" && is<Id<InstanceKey>>(subject)) {
                const file = this.positions.at(program.instance(subject).module.position) - 1;
                editRow(this.rows, file).functions.append(selection.facts.bodies.instance(subject));
            } else if (row.reason === "Constant" && is<Id<ModuleConstantKey>>(subject)) {
                const file = this.positions.at(program.constant(subject).module.position) - 1;
                editRow(this.rows, file).constants.append(subject);
            }
        }
        const kernels: borrow<SelectedKernels> = selection.facts.kernels;
        for (let i: uint32 = 0; i < kernels.hosts.count(); i += 1) {
            const number = kernels.hostNumber(kernels.hosts.at(i).position);
            if (number < selection.facts.bodies.count) {
                continue;
            }
            const id = selection.body(number, new Host()).id;
            if (is<Id<InstanceKey>>(id)) {
                const file = this.positions.at(program.instance(id).module.position) - 1;
                editRow(this.rows, file).functions.append(number);
            }
        }
        for (let i: uint32 = 0; i < rowCount(selection.facts.attributes); i += 1) {
            const index = rowAt(selection.facts.attributes, i);
            const row = program.attributes.at(index);
            if (row.core === null || !row.core.same(attrDeprecated)) {
                continue;
            }
            if (!row.place.same(attrClass) && !row.place.same(attrRecord) && !row.place.same(attrField)) {
                continue;
            }
            const file = this.positions.at(program.site(row.subject).module.position);
            if (file !== 0) {
                editRow(this.rows, file - 1).notes.append(index);
            }
        }
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    at(file: uint32): borrow<OutputModule, this> {
        return rowAt(this.rows, file);
    }

    position(module: ModuleId): uint32 {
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
