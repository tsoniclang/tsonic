import { PairIndex } from "@base/identity/pair-index";
import { zeros } from "@base/identity/uint32-vector";
import { TextIndex } from "@base/text/text-index";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
import type { TypeId } from "@types/rows/type-rows";
import { Forms, valueType } from "../emit/types/typing.js";
import { kindSequence, kindAsyncSequence, kindCallable, kindMap, labelOf } from "@types/domains/domains";
import type { ClassLayout, InterfaceLayout } from "@core/storage/layout";
import { concat, decimal } from "../platform/format.js";
import { structName } from "../layout/class.js";
import { viewName } from "../layout/view.js";
import { tagged, unionName, loanName } from "../layout/union.js";
import type { Layout } from "../layout/layout.js";
import { arrowName, publicIdentifier, qualified } from "../selection/names.js";
import type { OutputStructs } from "../selection/structs.js";
import { PublicName } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import { RustPublicType } from "./manifest.js";

class Projection {
    readonly type: TypeId;
    readonly path: string;
    readonly source: string;
    readonly target: string;
    readonly category: string;
    constructor(type: TypeId, path: string, source: string, target: string, category: string) {
        this.type = type;
        this.path = path;
        this.source = source;
        this.target = target;
        this.category = category;
    }
}

function projection(program: Program, names: TypeNames, type: TypeId): Projection | null {
    const nominal: borrow<ClassLayout | null> = program.classLayout(type);
    const view: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
    if (nominal !== null || view !== null) {
        const suffix = program.types.argumentCount(type) === 0 ? "" : concat("_", names.code(type));
        if (nominal !== null) {
            const path = program.module(program.site(nominal.origin).module).name;
            return new Projection(type, path, concat(nominal.name, suffix), structName(type), "class");
        }
        if (view !== null) {
            const path = program.module(program.site(view.origin).module).name;
            return new Projection(type, path, concat(view.name, suffix), viewName(type), "interface");
        }
    }
    if (program.types.kind(type).same(kindMap)) return null;
    const alias = names.alias(type);
    const path = alias === null ? "" : program.module(program.site(alias.origin).module).name;
    const code = names.code(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        return new Projection(type, path, alias === null ? concat("Sequence_", code) : alias.name, "", "sequence");
    }
    if (program.types.kind(type).same(kindCallable)) {
        return new Projection(type, path, alias === null ? concat("Function_", code) : alias.name, arrowName(type), "function");
    }
    if (tagged(program, type)) {
        return new Projection(type, path, alias === null ? concat("Union_", code) : alias.name, unionName(type), "union");
    }
    return new Projection(type, path, alias === null ? concat("Record_", code) : alias.name, structName(type), "record");
}

function part(program: Program, names: TypeNames, type: TypeId): string {
    return concat(labelOf(program.types.kind(type)), concat("_", names.code(type)));
}

function parts(program: Program, names: TypeNames, type: TypeId, item: mut<RustPublicType>): void {
    const fields = program.fieldsOf(type);
    if (program.types.kind(type).same(kindSequence) || program.types.kind(type).same(kindAsyncSequence)) {
        appendRow(item.parts, part(program, names, program.types.argument(type, 0)));
    } else if (fields !== null) {
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = program.field(program.at(fields, i));
            if (!field.restricted) appendRow(item.parts, concat(field.name, concat(": ", part(program, names, field.type))));
        }
    } else if (tagged(program, type)) {
        for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
            appendRow(item.parts, part(program, names, program.types.member(type, i)));
        }
    } else if (program.types.kind(type).same(kindCallable)) {
        for (let i: uint32 = 0; i < program.types.parameterCount(type); i += 1) {
            appendRow(item.parts, part(program, names, program.types.parameterType(type, i)));
        }
        appendRow(item.parts, concat("result: ", part(program, names, program.types.resultType(type))));
    } else {
        const view: borrow<InterfaceLayout | null> = program.interfaceLayout(type);
        if (view === null) return;
        for (let i: uint32 = 0; i < view.requirements.count; i += 1) {
            const signature = program.requirement(program.requirementAt(type, i)).signature;
            appendRow(item.parts, concat("call_", concat(decimal(i), concat(": ", part(program, names, signature.result)))));
        }
    }
}

export class Spellings {
    private seen: TextIndex;
    private repeated: TextIndex;
    constructor() {
        this.seen = new TextIndex(0xffff_fff0);
        this.repeated = new TextIndex(0xffff_fff0);
    }
    add(this: mut<Spellings>, name: string): void {
        if (this.seen.lookup(name) !== null) this.repeated.intern(name);
        else this.seen.intern(name);
    }
    get(name: string, path: string): string {
        const word = publicIdentifier(name);
        return this.repeated.lookup(name) === null ? word : qualified(path, word);
    }
    helper(name: string, path: string, suffix: string): string {
        const proposed = concat(name, suffix);
        const used = this.seen.lookup(proposed) !== null;
        const chosen = used ? concat("ts0_helper_", publicIdentifier(proposed)) : publicIdentifier(proposed);
        return this.repeated.lookup(name) === null ? chosen : qualified(path, chosen);
    }
}

export function exposeTypes(root: mut<Tree>, program: Program, structs: OutputStructs, layout: Layout, names: TypeNames): List<RustPublicType> {
    // Group selected spellings once in source order, without exposing unselected types.
    let aliases = new PairIndex();
    let counts = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.aliases(); i += 1) {
        const alias = program.alias(i);
        if (!names.selected(alias.root)) continue;
        const key = alias.type.position;
        const count = counts.at(key);
        aliases.insert(key, count, i);
        counts.replace(key, count + 1);
    }
    let rows = createList<Projection>();
    let spellings = new Spellings();
    for (let i: uint32 = 0; i < structs.exposed + structs.sequences.count(); i += 1) {
        const type = i < structs.exposed ? structs.types.at(i) : structs.sequences.at(i - structs.exposed);
        const row = projection(program, names, type);
        if (row === null) continue;
        spellings.add(row.source);
        for (let j: uint32 = 0; j < counts.at(type.position); j += 1) {
            const index = aliases.lookup(type.position, j);
            if (index === null) continue;
            const alias = program.alias(index);
            if (alias.name !== row.source) spellings.add(alias.name);
        }
        appendRow(rows, move(row));
    }
    let result = createList<RustPublicType>();
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const name = spellings.get(row.source, row.path);
        const representation = row.target === "" ? valueType(root, new Forms(program, layout), row.type) : null;
        root.publicNames.add(new PublicName(row.target, name, representation));
        let item = new RustPublicType(name, row.category, row.path);
        item.extended = names.collided(row.type);
        parts(program, names, row.type, item);
        for (let j: uint32 = 0; j < counts.at(row.type.position); j += 1) {
            const index = aliases.lookup(row.type.position, j);
            if (index === null) continue;
            const alias = program.alias(index);
            if (alias.name === row.source) continue;
            const second = spellings.get(alias.name, program.module(alias.root).name);
            if (second === name) continue;
            root.publicNames.add(new PublicName(row.target, second, representation));
            appendRow(item.aliases, second);
        }
        if (layout.sliced(row.type)) root.publicNames.add(new PublicName(concat(row.target, "_Read"), spellings.helper(row.source, row.path, "_Read"), null));
        if (tagged(program, row.type)) root.publicNames.add(new PublicName(loanName(row.type), spellings.helper(row.source, row.path, "_Loan"), null));
        appendRow(result, move(item));
    }
    return move(result);
}
