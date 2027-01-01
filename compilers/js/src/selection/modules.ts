import type { SelectedKernels } from "@program/targets/publication/select";
import { numberedName } from "@base/text/digits";
import { TextIndex } from "@base/text/text-index";
import { Id } from "@base/identity/id";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import { attrClass, attrDeprecated, attrField, attrRecord } from "@program/rows/attributes";
import { IdList } from "@base/identity/list";
import type { InstanceKey, ModuleConstantKey } from "@core/storage/key";
import { Host } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/publication/select";
import type { Program } from "@program/rows/program";
import type { ModuleId, ModuleKey } from "@source/project";
import { type borrow, Error, is, type uint32 } from "@platform/core";
import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { unitWidth } from "@platform/text";
import { concat } from "../platform/format.js";

// Files and the manifest use logical paths. Only ES references are URLs.
export function urlPath(path: string): string {
    const length = unitLength(path);
    let start: uint32 = 0;
    let out = "";
    for (let i: uint32 = 0; i < length;) {
        const point = scalarAt(path, i);
        if (point === null) {
            throw new Error("Invalid output path");
        }
        const next = i + unitWidth(point);
        if (point <= 0x20 || point === 0x22 || point === 0x23 || point === 0x25 || point === 0x3f || point === 0x5c) {
            const digits = "0123456789ABCDEF";
            const high = point >> 4;
            const low = point & 15;
            out = concat(out, sliceUnits(path, start, i) ?? "");
            out = concat(out, concat("%", sliceUnits(digits, high, high + 1) ?? ""));
            out = concat(out, sliceUnits(digits, low, low + 1) ?? "");
            start = next;
        }
        i = next;
    }
    return start === 0 ? path : concat(out, sliceUnits(path, start, length) ?? "");
}

// An output file and what is defined in it, in the order of the program.
export class OutputModule {
    readonly module: ModuleId;
    readonly stem: string;
    readonly types: string;
    readonly path: string;
    functions: Uint32Vector;
    constants: IdList<ModuleConstantKey>;
    notes: Uint32Vector;

    constructor(module: ModuleId, stem: string) {
        this.module = module;
        this.stem = stem;
        this.path = concat(this.stem, ".mjs");
        this.types = concat(this.stem, ".d.ts");
        this.functions = new Uint32Vector(0xffff_ffff);
        this.constants = new IdList<ModuleConstantKey>();
        this.notes = new Uint32Vector(0xffff_ffff);
    }

    private prefix(start: uint32): string {
        let up = "";
        for (let i = start; i < unitLength(this.path);) {
            const point = scalarAt(this.path, i);
            if (point === null) {
                throw new Error("Invalid output module path");
            }
            if (point === 47) {
                up = concat(up, "../");
            }
            i += unitWidth(point);
        }
        return up === "" ? "./" : up;
    }

    relative(path: string): string {
        let start: uint32 = 0;
        for (let i: uint32 = 0; i < unitLength(this.path) && i < unitLength(path);) {
            const point = scalarAt(this.path, i);
            const other = scalarAt(path, i);
            if (point === null || other === null || point !== other) {
                break;
            }
            i += unitWidth(point);
            if (point === 47) {
                start = i;
            }
        }
        return concat(this.prefix(start), urlPath(sliceUnits(path, start, unitLength(path)) ?? ""));
    }

    library(specifier: string): string {
        if ((sliceUnits(specifier, 0, 2) ?? "") === "./") {
            return concat(this.prefix(0), sliceUnits(specifier, 2, unitLength(specifier)) ?? "");
        }
        return (sliceUnits(specifier, 0, 3) ?? "") === "../" ? concat(this.prefix(0), specifier) : specifier;
    }
}

function rootOf(stem: string): string {
    for (let i: uint32 = 0; i < unitLength(stem);) {
        const point = scalarAt(stem, i);
        if (point === null) {
            break;
        }
        if (point === 47) {
            return sliceUnits(stem, 0, i) ?? "";
        }
        i += unitWidth(point);
    }
    return stem;
}

function available(stem: string, packages: TextIndex): string {
    const root = rootOf(stem);
    if (
        root !== "runtime" &&
        root !== "manifest.json" &&
        root !== "start.mjs" &&
        root !== "handles.d.ts" &&
        root !== ".tsonic"
    ) {
        return stem;
    }
    let number: uint32 = 2;
    let name = numberedName(root, number);
    while (packages.lookup(name) !== null) {
        number += 1;
        name = numberedName(root, number);
    }
    return concat(name, sliceUnits(stem, unitLength(root), unitLength(stem)) ?? "");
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
        let packages = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.positions.at(i) !== 0) {
                packages.intern(rootOf(selection.facts.names.path(new Id<ModuleKey>(i))));
            }
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            if (this.positions.at(position) === 0) {
                continue;
            }
            const file = rowCount(this.rows);
            const module = new Id<ModuleKey>(position);
            appendRow(this.rows, new OutputModule(module, available(selection.facts.names.path(module), packages)));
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
