import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Entry, ExportedAlias } from "@program/rows/boundary";
import { CapturePart, FieldPart, ImplementationPart, type TypeContents } from "@program/types/type-contents";
import type { TypeNames } from "@program/types/public-names";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { kindCallable, kindRecord, kindSequence } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "../layout/class.js";
import { PendingGroups } from "../layout/pending.js";
import type { Layout } from "../layout/layout.js";
import { dispatched, scalarUnion, tagged, wrappedArm } from "../layout/union.js";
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
    incoming: string | null;
    // §30.1. The companion of a host union with typed fields.
    readName: string | null;

    constructor(type: TypeId, module: ModuleId | null, name: string, origin: Origin | null, extended: boolean) {
        this.origin = origin;
        this.extended = extended;
        this.aliases = createList<string>();
        this.incoming = null;
        this.readName = null;
        this.type = type;
        this.module = module;
        this.name = name;
    }
}

// Start with public signatures. Traversing the shared named graph without
// its edge labels would also expose restricted fields and hidden captures.
export function publicTypes(program: Program, contents: TypeContents, entries: List<Entry>): Uint32Vector {
    let pending = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < rowCount(entries); i += 1) {
        const signature = program.instance(rowAt(entries, i).instance).signature;
        pending.append(signature.result);
        for (let j: uint32 = 0; j < signature.inputs.count; j += 1) {
            pending.append(program.input(program.at(signature.inputs, j)).type);
        }
    }
    let visible = zeros(program.types.count());
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (visible.at(type.position) !== 0) {
            continue;
        }
        visible.replace(type.position, 1);
        const fields = program.fieldsOf(type);
        for (let at = contents.first(type); at !== 0; at = contents.next(at)) {
            const edge = contents.edge(at);
            const path = edge.path;
            if (is<CapturePart | ImplementationPart>(path)) {
                continue;
            }
            if (is<FieldPart>(path) && fields !== null && program.field(program.at(fields, path.position)).restricted) {
                continue;
            }
            pending.append(edge.type);
        }
    }
    return move(visible);
}

function declared(program: Program, type: TypeId): Origin | null {
    const layout = program.classLayout(type);
    if (layout !== null) {
        return layout.origin;
    }
    const seen = program.interfaceLayout(type);
    return seen === null ? null : seen.origin;
}

function wanted(program: Program, type: TypeId): string {
    const seen = program.interfaceLayout(type);
    if (seen !== null) {
        return seen.name;
    }
    const layout = program.classLayout(type);
    if (layout === null) {
        throw new Error("Expected the declared class");
    }
    return layout.name;
}

function prefix(program: Program, type: TypeId): string {
    const kind = program.types.kind(type);
    if (kind.same(kindCallable)) {
        return "Function_";
    }
    if (kind.same(kindSequence)) {
        return "Sequence_";
    }
    return kind.same(kindRecord) ? "Record_" : "Union_";
}

// Alias spellings share one native module. Resolve a collision on both sides before placing either definition.
function repeated(program: Program, codes: TypeNames): TakenNames {
    let known = new TakenNames();
    let result = new TakenNames();
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (codes.selected(alias.root) && !known.take(0, alias.name)) {
            result.take(0, alias.name);
        }
    }
    return move(result);
}

function spelling(program: Program, alias: ExportedAlias, duplicates: TakenNames): string {
    return duplicates.has(0, alias.name) || alias.name === "main"
        ? qualified(program, alias.root, alias.name)
        : alias.name;
}

// The types that the output has a struct for, in the order of the program.
export class OutputStructs {
    readonly pending: PendingGroups;
    private rows: List<StructName>;
    // By type: one more than its row, or zero.
    private positions: Uint32Vector;
    // By type: one if the output names it.
    private readonly used: borrow<Uint32Vector, order>;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>) {
        this.rows = createList<StructName>();
        this.positions = zeros(program.types.count());
        this.used = order.types;
        this.pending = new PendingGroups(program, layout, order.types);
        const codes: borrow<TypeNames> = order.selection.facts.names;
        const duplicates = repeated(program, codes);
        const common = program.modules();
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            if (codes.selected(alias.root)) {
                names.take(common, spelling(program, alias, duplicates));
            }
        }
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!this.uses(type) || program.types.at(type).open) {
                continue;
            }
            const kind = program.types.kind(type);
            if (!kind.same(kindSequence) && !dispatched(kind) && !ownStruct(program, type)) {
                continue;
            }
            const origin = declared(program, type);
            const extended = codes.collided(type);
            if (origin !== null) {
                const module = program.site(origin).module;
                let name = wanted(program, type);
                if (program.types.argumentCount(type) !== 0) {
                    name = concat(concat(name, "_"), codes.code(type));
                }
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
                while (!names.take(common, name)) {
                    name = concat("_", name);
                }
                this.add(new StructName(type, null, name, null, extended));
            }
        }
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            const at = this.positions.at(alias.type.position);
            if (!codes.selected(alias.root) || at === 0) {
                continue;
            }
            const name = spelling(program, alias, duplicates);
            let row = editRow(this.rows, at - 1);
            if (row.module === null && row.name !== name) {
                appendRow(row.aliases, name);
            }
        }
        this.armNames(program, names);
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let row = editRow(this.rows, i);
            const type = row.type;
            if (!tagged(program, type) || scalarUnion(program, type)) {
                continue;
            }
            row.readName = names.free(program.modules(), concat(row.name, "Read"));
        }
        // Public types and aliases already have their names. Keep a native companion beside its descriptor.
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let row = editRow(this.rows, i);
            if (!dispatched(program.types.kind(row.type)) || !layout.outside.gives(row.type)) {
                continue;
            }
            const module = row.module;
            const at = module === null ? common : module.position;
            let name = concat("Native_", row.name);
            while (!names.take(at, name)) {
                name = concat("_", name);
            }
            row.incoming = name;
        }
    }

    private armNames(this: mut<OutputStructs>, program: Program, names: mut<TakenNames>): void {
        const count = rowCount(this.rows);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = this.row(i).type;
            if (!tagged(program, type)) {
                continue;
            }
            for (let a: uint32 = 0; a < program.types.memberCount(type); a += 1) {
                const arm = program.types.member(type, a);
                if (this.positions.at(arm.position) !== 0 || !wrappedArm(program, type, arm)) {
                    continue;
                }
                const name = names.free(program.modules(), "Character");
                this.add(new StructName(arm, null, name, null, false));
            }
        }
    }

    uses(type: TypeId): boolean {
        return this.used.at(type.position) !== 0;
    }

    private add(this: mut<OutputStructs>, row: owned<StructName>): void {
        this.positions.replace(row.type.position, rowCount(this.rows) + 1);
        appendRow(this.rows, move(row));
    }

    // Whether there is one that belongs to no module.
    common(): boolean {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            if (this.row(position).module === null) {
                return true;
            }
        }
        return false;
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    row(position: uint32): borrow<StructName, this> {
        return rowAt(this.rows, position);
    }

    at(type: TypeId): borrow<StructName, this> {
        const position = this.positions.at(type.position);
        if (position === 0) {
            throw new Error("A type without a struct in the output");
        }
        return this.row(position - 1);
    }
}
