import { DirectField, type FieldStorage, RawConstant, RawResult, SignedSize, UnsignedSize } from "../tree/choices.js";
import { rolePointer } from "@source/facts";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClassLayout } from "@core/storage/layout";
import { kindArray, kindBoolean, kindChar, kindString, kindList } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { type borrow, type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Boxes } from "./box.js";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

import { UnionNames } from "./union.js";

export class StructNames {
    unions: UnionNames;
    contracts: List<string>;
    evaluations: List<string>;
    joins: List<string>;
    questions: List<string>;
    constructors: List<string>;
    typeKey: string;
    dispose: string;
    tryDispose: string;
    readForm: string;
    endMarker: string;
    endRoute: string;
    tryEndRoute: string;
    private positions: Uint32Vector;
    private applications: Uint32Vector;
    private words: List<string>;
    private sources: List<string>;
    private modules: List<string>;

    constructor(count: uint32) {
        this.contracts = createList<string>();
        this.evaluations = createList<string>();
        this.joins = createList<string>();
        this.questions = createList<string>();
        this.constructors = createList<string>();
        this.typeKey = "";
        this.dispose = "";
        this.tryDispose = "";
        this.readForm = "";
        this.endMarker = "";
        this.endRoute = "";
        this.tryEndRoute = "";
        this.unions = new UnionNames();
        this.positions = zeros(count);
        this.applications = zeros(count);
        this.words = createList<string>();
        this.sources = createList<string>();
        this.modules = createList<string>();
    }

    alias(this: mut<StructNames>, id: TypeId, first: TypeId): void {
        const slot = this.positions.at(first.position);
        this.positions.replace(id.position, slot);
    }

    add(this: mut<StructNames>, type: TypeId, module: owned<string>, source: owned<string>, word: owned<string>): void {
        appendRow(this.modules, module);
        appendRow(this.sources, source);
        this.positions.replace(type.position, rowCount(this.words) + 1);
        appendRow(this.words, word);
    }

    apply(this: mut<StructNames>, id: TypeId, scope: owned<string>, word: owned<string>): void {
        appendRow(this.modules, scope);
        appendRow(this.words, word);
        appendRow(this.sources, word);
        this.applications.replace(id.position, rowCount(this.words));
    }

    application(id: TypeId, qualified: boolean): string | null {
        const slot = this.applications.at(id.position);
        if (slot === 0) {
            return null;
        }
        const word = rowAt(this.words, slot - 1);
        const scope = rowAt(this.modules, slot - 1);
        return qualified ? concat("crate::", concat(scope, concat("::", word))) : word;
    }

    /** Stem of the selected closed type, before Rust keyword escaping and scope collisions. */
    source(type: TypeId): borrow<string, this> {
        return rowAt(this.sources, this.positions.at(type.position) - 1);
    }

    name(type: TypeId): borrow<string, this> {
        return rowAt(this.words, this.positions.at(type.position) - 1);
    }
    sibling(type: TypeId, name: string): string {
        const module = rowAt(this.modules, this.positions.at(type.position) - 1);
        return concat("crate::", concat(module, concat("::", name)));
    }

    member(type: TypeId): string {
        const module = rowAt(this.modules, this.positions.at(type.position) - 1);
        return concat(module, concat("::", this.name(type)));
    }
    path(type: TypeId): string {
        return concat("crate::", this.member(type));
    }
}

export function nativeOwner(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && row.form.external !== null && !program.implicit(id);
}

export function identity(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(id);
    return layout !== null && layout.form.reference;
}

// Reference identity only requires an extra byte if the field tuple can be empty.
export function needsStride(program: Program, boxes: Boxes, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(id);
    if (layout === null || !layout.form.reference) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        if (!field.content.owned()) {
            continue;
        }
        const kind = program.types.storageKind(field.type);
        if (
            kind.numeric() ||
            kind.same(kindBoolean) ||
            kind.same(kindChar) ||
            kind.same(kindString) ||
            kind.same(kindList)
        ) {
            return false;
        }
        const payload = optionalPayload(program, field.type);
        if (boxes.has(payload ?? field.type)) {
            return false;
        }
    }
    return true;
}

/** True if the emitted value has exactly this number of parts. A native structure and a stored identity marker have further fields. */
export function wholeValue(program: Program, boxes: Boxes, type: TypeId, parts: uint32): boolean {
    if (program.types.kind(type).same(kindArray)) {
        const size = program.types.size(program.types.extent(type));
        return size !== null && size === parts;
    }
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout !== null && (layout.form.external !== null || needsStride(program, boxes, type))) {
        return false;
    }
    const fields = program.fieldsOf(type);
    return fields !== null && fields.count === parts;
}

export class FieldName implements ImplicitlyCopyable {
    readonly owner: string;
    readonly source: string;
    readonly native: string;
    readonly storage: FieldStorage | null;
    constructor(owner: owned<string>, source: owned<string>, native: owned<string>, storage: owned<string>) {
        this.storage =
            storage === "direct"
                ? new DirectField()
                : storage === "usize"
                  ? new UnsignedSize()
                  : storage === "isize"
                    ? new SignedSize()
                    : storage === "raw-result"
                      ? new RawResult()
                      : storage === "raw-constant"
                        ? new RawConstant()
                        : null;
        this.owner = owner;
        this.source = source;
        this.native = native;
    }
}

export function localField(position: uint32): string {
    return concat("field", decimal(position));
}

export function pointerClass(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && rolePointer.same(row.form.runtime);
}

// A type's storage is fixed before its first declaration or use.
export class FieldNames {
    readonly native: List<FieldName>;
    private first: Uint32Vector;
    private words: List<string>;

    constructor(count: uint32, native: owned<List<FieldName>>) {
        this.native = move(native);
        this.first = zeros(count);
        this.words = createList<string>();
    }

    append(this: mut<FieldNames>, type: TypeId, word: string): void {
        if (this.first.at(type.position) === 0) {
            this.first.replace(type.position, rowCount(this.words) + 1);
        }
        appendRow(this.words, word);
    }

    word(type: TypeId, position: uint32): string {
        const start = this.first.at(type.position);
        return start === 0 ? localField(position) : rowAt(this.words, start - 1 + position);
    }
}

export function nativeField(program: Program, paths: FieldNames, type: TypeId, position: uint32): FieldName | null {
    const names: borrow<List<FieldName>> = paths.native;
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.form.external === null) {
        return null;
    }
    const field = program.field(program.at(layout.fields, position));
    for (let i: uint32 = 0; i < rowCount(names); i += 1) {
        const name = rowAt(names, i);
        if (name.owner === layout.form.external && name.source === field.name) {
            return name;
        }
    }
    return null;
}

export function fieldTaken(program: Program, fields: FieldNames, type: TypeId, name: string): boolean {
    const layout = program.classLayout(type);
    if (layout === null) {
        return false;
    }
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        if (fieldName(program, fields, type, i) === name) {
            return true;
        }
    }
    return false;
}

export function fieldName(program: Program, names: FieldNames, type: TypeId, position: uint32): string {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.form.external === null) {
        return names.word(type, position);
    }
    const native = nativeField(program, names, type, position);
    return concat("r#", native === null ? program.field(program.at(layout.fields, position)).name : native.native);
}
