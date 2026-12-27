import { Graph } from "@base/order/graph";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import { type borrow, Error, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Entry, ExportedAlias } from "@program/rows/boundary";
import type { TypeNames } from "@program/types/public-names";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { kindCallable, kindRecord, kindSequence, kindUnion } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "../layout/class.js";
import type { Layout } from "../layout/layout.js";
import { dispatched } from "../layout/union.js";
import { qualified } from "./qualification.js";
import { concat } from "../platform/format.js";
import { TakenNames } from "./taken.js";

// The module with the structs of records and unions, which belong to no module of the program.
export const typesModule = "tsonic_types";

// The struct of a type of the program: a class, a record, a union, a function type, an interface or a sequence.
export class StructName {
    readonly type: TypeId;
    // Null for a record, a union, a function type and a sequence.
    readonly module: ModuleId | null;
    readonly name: string;

    readonly origin: Origin | null;
    readonly extended: boolean;
    aliases: List<string>;

    constructor(type: TypeId, module: ModuleId | null, name: string, origin: Origin | null, extended: boolean) {
        this.origin = origin;
        this.extended = extended;
        this.aliases = createList<string>();
        this.type = type;
        this.module = module;
        this.name = name;
    }
}

// From each closed type to the types that its form in Mojo names.
function partsOf(program: Program, visible: boolean): Graph {
    let graph = new Graph(program.types.count());
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.open(type)) continue;
        const kind = program.types.kind(type);
        if (kind.same(kindUnion) || kind.same(kindRecord)) {
            for (let part: uint32 = 0; part < program.types.partCount(type); part += 1) graph.connect(position, program.types.part(type, part).position);
        } else if (kind.same(kindCallable)) {
            graph.connect(position, program.types.resultType(type).position);
            for (let input: uint32 = 0; input < program.types.parameterCount(type); input += 1) {
                graph.connect(position, program.types.parameterType(type, input).position);
            }
        } else if (program.types.applied(type)) {
            for (let input: uint32 = 0; input < program.types.argumentCount(type); input += 1) graph.connect(position, program.types.argument(type, input).position);
        }
        const seen = program.interfaceLayout(type);
        if (seen !== null) {
            for (let i: uint32 = 0; i < seen.requirements.count; i += 1) {
                const signature = program.requirement(program.requirementAt(type, i)).signature;
                graph.connect(position, signature.result.position);
                for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
                    graph.connect(position, program.input(program.at(signature.inputs, j)).type.position);
                }
            }
        }
        const fields = program.fieldsOf(type);
        if (fields === null) continue;
        for (let at: uint32 = 0; at < fields.count; at += 1) {
            const field = program.field(program.at(fields, at));
            if (!visible || !field.restricted) graph.connect(position, field.type.position);
        }
    }
    return move(graph);
}

export function publicTypes(program: Program, entries: List<Entry>): Uint32Vector {
    let visible = zeros(program.types.count());
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const signature = program.instance(rowAt(entries, i).instance).signature;
        visible.replace(signature.result.position, 1);
        for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
            visible.replace(program.input(program.at(signature.inputs, j)).type.position, 1);
        }
    }
    partsOf(program, true).spread(visible);
    return move(visible);
}

function declared(program: Program, type: TypeId): Origin | null {
    const layout = program.classLayout(type);
    if (layout !== null) return layout.origin;
    const seen = program.interfaceLayout(type);
    return seen === null ? null : seen.origin;
}

function wanted(program: Program, type: TypeId): string {
    const seen = program.interfaceLayout(type);
    if (seen !== null) return seen.name;
    const layout = program.classLayout(type);
    if (layout === null) throw new Error("Expected the declared class");
    return layout.name;
}

function prefix(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) return "Function_";
    if (kind.same(kindSequence)) return "Sequence_";
    return kind.same(kindRecord) ? "Record_" : "Union_";
}

// Alias spellings share one native module. Resolve a collision on both sides before placing either definition.
function repeated(program: Program, codes: TypeNames): TakenNames {
    let known = new TakenNames();
    let result = new TakenNames();
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (codes.selected(alias.root) && !known.take(0, alias.name)) result.take(0, alias.name);
    }
    return move(result);
}

function spelling(program: Program, alias: ExportedAlias, duplicates: TakenNames): string {
    return duplicates.has(0, alias.name) || alias.name === "main" ? qualified(program, alias.root, alias.name) : alias.name;
}

// The types that the output has a struct for, in the order of the program.
export class OutputStructs {
    private rows: List<StructName>;
    // By type: one more than its row, or zero.
    private positions: Uint32Vector;
    // By type: one if the output names it.
    private readonly used: borrow<Uint32Vector, order>;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>) {
        this.rows = createList<StructName>();
        this.positions = zeros(program.types.count());
        this.used = order.types;
        const codes: borrow<TypeNames> = order.selection.names;
        const duplicates = repeated(program, codes);
        const common = program.modules();
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            if (codes.selected(alias.root)) names.take(common, spelling(program, alias, duplicates));
        }
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!this.uses(type) || program.types.open(type)) continue;
            const kind = program.types.kind(type);
            if (!kind.same(kindSequence) && !dispatched(kind) && !ownStruct(program, type)) continue;
            const origin = declared(program, type);
            const extended = codes.collided(type);
            if (origin !== null) {
                const module = program.site(origin).module;
                let name = wanted(program, type);
                if (program.types.argumentCount(type) !== 0) name = concat(concat(name, "_"), codes.code(type));
                if (!names.take(module.position, name)) {
                    name = qualified(program, module, name);
                    names.take(module.position, name);
                }
                this.add(new StructName(type, module, name, origin, extended));
                continue;
            }
            const alias = codes.alias(type);
            if (alias !== null) {
                this.add(new StructName(type, null, spelling(program, alias, duplicates), alias.origin, extended));
            } else {
                let name = concat(prefix(program, type), codes.code(type));
                while (!names.take(common, name)) name = concat("_", name);
                this.add(new StructName(type, null, name, null, extended));
            }
        }
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            const at = this.positions.at(alias.type.position);
            if (!codes.selected(alias.root) || at === 0) continue;
            const name = spelling(program, alias, duplicates);
            let row = editRow(this.rows, at - 1);
            if (row.module === null && row.name !== name) appendRow(row.aliases, name);
        }
    }

    uses(type: TypeId): boolean { return this.used.at(type.position) !== 0; }

    private add(this: mut<OutputStructs>, row: owned<StructName>): void {
        this.positions.replace(row.type.position, rowCount(this.rows) + 1);
        appendRow(this.rows, move(row));
    }

    // Whether there is one that belongs to no module.
    common(): boolean {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) if (this.row(position).module === null) return true;
        return false;
    }

    count(): uint32 { return rowCount(this.rows); }
    row(position: uint32): borrow<StructName, this> { return rowAt(this.rows, position); }

    at(type: TypeId): borrow<StructName, this> {
        const position = this.positions.at(type.position);
        if (position === 0) throw new Error("A type without a struct in the output");
        return this.row(position - 1);
    }
}
