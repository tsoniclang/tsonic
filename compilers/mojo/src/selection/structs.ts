import type { Families } from "../layout/definitions.js";
import { TextIndex } from "@base/text/text-index";
import type { Spelling } from "./spelling.js";
import { typeName } from "./spelling.js";
import { PairIndex } from "@base/identity/pair-index";
import { IdList } from "@base/identity/list";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Origin } from "@core/storage/origin";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Entry } from "@program/rows/boundary";
import { CapturePart, FieldPart, ImplementationPart, type TypeContents } from "@program/types/type-contents";
import type { TypeNames } from "@program/types/public-names";
import type { Program } from "@program/rows/program";
import type { OutputOrder } from "./exports.js";
import type { ModuleId } from "@source/project";
import { kindSequence } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct, fieldAt, fieldName } from "../layout/class.js";
import { PendingGroups } from "../layout/pending.js";
import type { Layout } from "../layout/layout.js";
import { dispatched, scalarUnion, tagged, wrappedArm } from "../layout/union.js";
import { concat } from "../platform/format.js";
import { Stems, TakenNames } from "./taken.js";

// The module with the structs of records and unions, which belong to no module of the program.
export const typesModule = "tsonic_types";

// The struct of a type of the program: a class, a record, a union, a function type, an interface or a sequence.
export class StructName {
    readonly type: TypeId;
    // Null for shapes without a source home.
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

function emitted(program: Program, order: OutputOrder, type: TypeId): boolean {
    if (order.types.at(type.position) === 0 || program.types.at(type).open) {
        return false;
    }
    const kind = program.types.kind(type);
    return kind.same(kindSequence) || dispatched(kind) || ownStruct(program, type);
}

// Use the shared spelling of an alias before the words of a structural type.
function closedName(codes: TypeNames, type: TypeId): string {
    const prefix = codes.home(type) === null ? "" : codes.plainType(type);
    return typeName(prefix, codes.type(type));
}

function definitionHome(program: Program, codes: TypeNames, families: Families, type: TypeId): ModuleId | null {
    if (!families.applied(type)) {
        return codes.home(type);
    }
    const layout = program.classLayout(type);
    const record = families.source.record(type);
    const origin = layout !== null ? layout.origin : record === null ? null : record.origin;
    return origin === null ? codes.home(type) : program.site(origin).module;
}

function preferredName(program: Program, codes: TypeNames, families: Families, type: TypeId): string {
    if (tagged(program, type)) {
        return families.source.unionName(type);
    }
    const declaration = program.classLayout(type);
    if (declaration !== null && families.applied(type)) {
        return declaration.name;
    }
    const record = families.applied(type) ? families.source.record(type) : null;
    if (record !== null && record.name !== null) {
        return record.name;
    }
    return codes.home(type) === null ? typeName("", codes.plainType(type)) : codes.plainType(type);
}

// The types that the output has a struct for, in the order of the program.
export class OutputStructs {
    readonly spelling: Spelling;
    readonly pending: PendingGroups;
    private rows: List<StructName>;
    private fieldKeys: TextIndex;
    private fieldPositions: PairIndex;
    private fieldWords: List<string>;
    private armPositions: PairIndex;
    private armWords: List<string>;
    // By type: one more than its row, or zero.
    private positions: Uint32Vector;
    // By type: one if the output names it.
    private readonly used: borrow<Uint32Vector, order>;

    constructor(program: Program, order: OutputOrder, layout: Layout, names: mut<TakenNames>, families: Families) {
        this.spelling = order.spelling;
        this.rows = createList<StructName>();
        this.fieldKeys = new TextIndex(0xffff_fff0);
        this.fieldPositions = new PairIndex();
        this.fieldWords = createList<string>();
        this.armPositions = new PairIndex();
        this.armWords = createList<string>();
        this.positions = zeros(program.types.count());
        this.used = order.types;
        this.pending = new PendingGroups(program, layout, order.types);
        const codes: borrow<TypeNames> = order.selection.facts.names;
        const common = program.modules();
        let stems = new Stems();
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (emitted(program, order, type) && families.groups.layout(type).same(type)) {
                const module = definitionHome(program, codes, families, type);
                const source = preferredName(program, codes, families, type);
                const plain = order.spelling.type(source);
                const full =
                    families.applied(type) || (module === null && tagged(program, type))
                        ? plain
                        : order.spelling.type(closedName(codes, type));
                stems.request(module === null ? common : module.position, plain, full, source);
            }
        }
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!emitted(program, order, type) || !families.groups.layout(type).same(type)) {
                continue;
            }
            const module = definitionHome(program, codes, families, type);
            const group = module === null ? common : module.position;
            const source = preferredName(program, codes, families, type);
            const plain = order.spelling.type(source);
            const full =
                families.applied(type) || (module === null && tagged(program, type))
                    ? plain
                    : order.spelling.type(closedName(codes, type));
            const name = stems.choose(names, group, plain, full, source);
            const alias = codes.alias(type);
            const origin = declared(program, type) ?? (alias === null ? null : alias.origin);
            this.add(new StructName(type, module, name, origin, false));
        }
        // The representative of a family can come after its members.
        for (let position: uint32 = 0; position < this.used.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            const first = families.groups.layout(type);
            if (!first.same(type) && emitted(program, order, type)) {
                const row = this.positions.at(first.position);
                this.positions.replace(position, row);
            }
        }
        let exported = new TakenNames();
        for (let i: uint32 = 0; i < program.aliases(); i += 1) {
            const alias = program.alias(i);
            const at = this.positions.at(alias.type.position);
            const styled = order.spelling.type(alias.name);
            if (!codes.selected(alias.root) || at === 0 || !exported.take(at, styled)) {
                continue;
            }
            const row = rowAt(this.rows, at - 1);
            if (row.name !== styled && codes.plainType(alias.type) !== alias.name) {
                const module = row.module;
                const name = names.suggested(module === null ? common : module.position, styled, 2, false);
                let target = editRow(this.rows, at - 1);
                appendRow(target.aliases, name);
            }
        }
        this.fieldNames(program);
        this.armNames(program, codes, names);
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let row = editRow(this.rows, i);
            const type = row.type;
            if (!tagged(program, type) || scalarUnion(program, type)) {
                continue;
            }
            const module = row.module;
            row.readName = names.free(module === null ? common : module.position, concat(row.name, "Read"));
        }
        // Public types and aliases already have their names. Keep a native companion beside its descriptor.
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            let row = editRow(this.rows, i);
            if (!dispatched(program.types.kind(row.type)) || !layout.outside.gives(row.type)) {
                continue;
            }
            const module = row.module;
            const at = module === null ? common : module.position;
            const name = names.free(at, order.spelling.type(concat("Native_", row.name)));
            row.incoming = name;
        }
    }

    private fieldNames(this: mut<OutputStructs>, program: Program): void {
        let names = new TakenNames();
        for (let i: uint32 = 0; i < rowCount(this.rows); i += 1) {
            const type = this.row(i).type;
            const fields = program.fieldsOf(type);
            if (fields === null || !ownStruct(program, type)) {
                continue;
            }
            for (let pass: uint32 = 0; pass < 2; pass += 1) {
                for (let k: uint32 = 0; k < fields.count; k += 1) {
                    const source = fieldAt(program, type, k).name;
                    const styled = this.spelling.value(source);
                    if ((styled === source) !== (pass === 0)) {
                        continue;
                    }
                    const wanted = fieldName(program, type, styled);
                    const word = names.has(type.position, wanted) ? concat(wanted, "_field") : wanted;
                    const key = this.fieldKeys.intern(source);
                    if (key === null) {
                        throw new Error("Too many field names");
                    }
                    this.fieldPositions.insert(type.position, key, rowCount(this.fieldWords));
                    appendRow(this.fieldWords, names.free(type.position, word));
                }
            }
        }
    }

    field(type: TypeId, name: string): string {
        const key = this.fieldKeys.lookup(name);
        const index = this.positions.at(type.position);
        const owner = index === 0 ? type : this.row(index - 1).type;
        const position = key === null ? null : this.fieldPositions.lookup(owner.position, key);
        return position === null ? name : rowAt(this.fieldWords, position);
    }

    private armNames(this: mut<OutputStructs>, program: Program, codes: TypeNames, names: mut<TakenNames>): void {
        let alternatives = new TakenNames();
        const count = rowCount(this.rows);
        for (let i: uint32 = 0; i < count; i += 1) {
            const type = this.row(i).type;
            if (!tagged(program, type)) {
                continue;
            }
            for (let a: uint32 = 0; a < program.types.memberCount(type); a += 1) {
                const arm = program.types.member(type, a);
                const word = alternatives.free(type.position, this.spelling.value(closedName(codes, arm)));
                this.armPositions.insert(type.position, arm.position, rowCount(this.armWords));
                appendRow(this.armWords, word);
                if (this.positions.at(arm.position) !== 0 || !wrappedArm(program, type, arm)) {
                    continue;
                }
                const name = names.free(program.modules(), "Character");
                this.add(new StructName(arm, null, name, null, false));
            }
        }
    }

    arm(union: TypeId, type: TypeId): string {
        const position = this.armPositions.lookup(union.position, type.position);
        if (position === null) {
            throw new Error("An arm without a name in this union");
        }
        return rowAt(this.armWords, position);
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
