import type { ResultMode } from "@types/rows/origins";
import { Id } from "@base/identity/id";
import { ClassType, InterfaceType, LibraryType, Primitive, RecordType, Signature, type Type, type TypeId, type TypeRow, UnionType } from "@types/rows/type-rows";
import { widthOf } from "@types/domains/numbers";
import { domainInt64, domainUInt64, domainInt128, domainUInt128, domainUInt8, type Library, libraryArray, libraryIndex, libraryList, libraryMap,
    libraryMatch, libraryPosition, libraryRegExp, librarySet, librarySlice,
    libraryUnknown, NumericDomain } from "@names/declarations/standard";
import { appendRow, createList, type List, rowAt } from "@platform/list";
import type { ClassForm, Field } from "@core/storage/layout";
import type { Run } from "@core/storage/run";
import { categoryValue } from "@source/facts";
import type { Program } from "@program/rows/program";
import { type Kind, kindAbsence, kindBoolean, kindChar, kindEntry, kindFloat16, kindString, kindUnsafeCell, kindWord } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import { type borrow, Error, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";

// What `typeof` or a comparison with `null` can tell about a value.
class Form implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Form): boolean { return this.label === other.label; }
}

export type { Form };

export const formNull = new Form("null");
export const formNumber = new Form("number");
export const formBigInt = new Form("bigint");
export const formBoolean = new Form("boolean");
export const formString = new Form("string");
export const formFunction = new Form("function");
export const formObject = new Form("object");
// An `Unknown` can be anything, so no test tells it apart.
const formUnknown = new Form("unknown");

// A truth value, a text, a character, an index or absence, or an object of the runtime that never changes: a position, a pattern, a match.
// An entry of a map is one too.
export class PlainShape implements ImplicitlyCopyable {
    readonly form: Form;
    // For messages.
    readonly name: string;

    constructor(form: Form, name: string) {
        this.form = form;
        this.name = name;
    }
}

export class NumberShape implements ImplicitlyCopyable {
    readonly domain: NumericDomain;

    constructor(domain: NumericDomain) { this.domain = domain; }
}

// An object with fields that the program names: a class or a record type.
export class ObjectShape implements ImplicitlyCopyable {
    readonly fields: Run<Field>;
    // Null for a record type.
    readonly form: ClassForm | null;

    constructor(fields: Run<Field>, form: ClassForm | null) {
        this.fields = fields;
        this.form = form;
    }

    // The id that a target gave to the type of a library, or null.
    external(): string | null {
        const form = this.form;
        return form === null ? null : form.external;
    }
}

export class ArrayShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly length: uint32;
    // Whether it is a `Uint8Array`.
    readonly packed: boolean;

    readonly half: boolean;

    constructor(element: TypeId, length: uint32, packed: boolean, half: boolean) {
        this.element = element;
        this.length = length;
        this.half = half;
        this.packed = packed;
    }
}

export class ListShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    // Whether the elements are in the field `data` of an object of the runtime, which is a `Uint8Array`.
    readonly packed: boolean;

    constructor(element: TypeId, packed: boolean) {
        this.element = element;
        this.packed = packed;
    }
}

// A `Map` from a key to an object with the key and the value, or a `Set`.
export class MapShape implements ImplicitlyCopyable {
    // Null for a set.
    readonly value: TypeId | null;

    constructor(value: TypeId | null) { this.value = value; }
}

// An object with a part of an array: its storage, the first index and the number of elements.
export class SliceShape implements ImplicitlyCopyable {
    readonly element: TypeId;
    readonly packed: boolean;

    constructor(element: TypeId, packed: boolean) {
        this.element = element;
        this.packed = packed;
    }
}

// An object of a library, or an `Unknown`. The program only passes it on.
export class HandleShape implements ImplicitlyCopyable {
    constructor() {}
}

export class FunctionShape implements ImplicitlyCopyable {
    constructor() {}
}

// A class that is seen through an interface.
export class ViewShape implements ImplicitlyCopyable {
    constructor() {}
}

// An object of the runtime, for example `Shared<Item>` with `Item` as payload.
export class ResourceShape implements ImplicitlyCopyable {
    readonly library: Library;
    readonly payload: TypeId | null;

    constructor(library: Library, payload: TypeId | null) {
        this.library = library;
        this.payload = payload;
    }
}

export class UnionShape implements ImplicitlyCopyable {
    readonly count: uint32;
    readonly tagged: boolean;
    // Absence is an arm.
    readonly nullable: boolean;

    constructor(count: uint32, tagged: boolean, nullable: boolean) {
        this.count = count;
        this.tagged = tagged;
        this.nullable = nullable;
    }
}

export type Shape = PlainShape | NumberShape | HandleShape | ObjectShape | ArrayShape | ListShape | MapShape | SliceShape | FunctionShape | ViewShape
    | ResourceShape | UnionShape;

function formOf(type: Type): Form {
    if (is<Primitive>(type)) return plainForm(type.domain);
    if (is<LibraryType>(type)) {
        if (type.family.same(libraryUnknown)) return formUnknown;
        return type.family.same(libraryIndex) ? formNumber : formObject;
    }
    return is<Signature>(type) ? formFunction : formObject;
}

function plainForm(kind: Kind): Form {
    const subject = kind.domain();
    if (subject !== null) return wide(subject) ? formBigInt : formNumber;
    if (kind.same(kindChar)) return formNumber;
    if (kind.same(kindAbsence)) return formNull;
    if (kind.same(kindBoolean)) return formBoolean;
    return kind.same(kindString) ? formString : formObject;
}

export function wide(domain: NumericDomain): boolean {
    return domain.same(domainInt64) || domain.same(domainUInt64) || domain.same(domainInt128) || domain.same(domainUInt128);
}

// The number of bits.
export function width(domain: NumericDomain): uint32 {
    return widthOf(domain);
}

function nullable(types: Types, union: TypeId): boolean {
    for (let position: uint32 = 0; position < types.alternativeCount(union); position += 1) {
        if (formOf(types.at(types.alternative(union, position)).shape).same(formNull)) return true;
    }
    return false;
}

// Two arms with the same form need a tag, and so does every arm beside an `Unknown`.
function ambiguous(types: Types, union: TypeId): boolean {
    const count = types.alternativeCount(union);
    for (let left: uint32 = 1; left < count; left += 1) {
        const form = formOf(types.at(types.alternative(union, left)).shape);
        for (let right: uint32 = 0; right < left; right += 1) {
            const other = formOf(types.at(types.alternative(union, right)).shape);
            if (other.same(form) || other.same(formUnknown) || form.same(formUnknown)) return true;
        }
    }
    return false;
}

function bytes(types: Types, element: TypeId): boolean {
    const subject = types.kind(element).domain();
    return subject !== null && subject.same(domainUInt8);
}

// Read loans of an inline cell or word must observe changes through other loans.
// A slice loan already carries its array and bounds.
export function replaceable(types: Types, type: TypeId, mode: ResultMode): boolean {
    if (mode.value()) return false;
    const shape = types.at(type).shape;
    if (mode.mutable()) return !(is<LibraryType>(shape) && shape.family.same(librarySlice));
    const kind = types.kind(type);
    return kind.same(kindUnsafeCell) || kind.same(kindWord);
}

function libraryShape(types: Types, type: TypeId, library: Library): Shape {
    if (library.same(libraryIndex)) return new PlainShape(formNumber, library.name());
    if (library.same(libraryPosition) || library.same(libraryRegExp) || library.same(libraryMatch)) return new PlainShape(formObject, library.name());
    if (library.same(libraryUnknown)) return new HandleShape();
    if (library.arity() === 0) return new ResourceShape(library, null);
    if (library.same(librarySet)) return new MapShape(null);
    if (library.same(libraryMap)) return new MapShape(types.argument(type, 1));
    const payload = types.argument(type, 0);
    if (library.same(libraryList)) return new ListShape(payload, bytes(types, payload));
    if (library.same(librarySlice)) return new SliceShape(payload, bytes(types, payload));
    if (!library.same(libraryArray)) return new ResourceShape(library, payload);
    const length = types.size(types.extent(type));
    if (length === null) throw new Error("Open array length");
    return new ArrayShape(payload, length, bytes(types, payload), types.kind(payload).same(kindFloat16));
}

function plainShape(kind: Kind): Shape | null {
    const subject = kind.domain();
    if (subject !== null) return new NumberShape(subject);
    if (kind.same(kindChar)) return new PlainShape(formNumber, "Char");
    if (kind.same(kindString)) return new PlainShape(formString, "String");
    if (kind.same(kindEntry)) return new PlainShape(formObject, "Entry");
    return kind.same(kindAbsence) || kind.same(kindBoolean) ? new PlainShape(plainForm(kind), plainForm(kind).label) : null;
}

// Null for a type that no value has.
function shapeOf(program: Program, type: TypeId): Shape | null {
    const types: borrow<Types> = program.types;
    const row = types.at(type);
    if (row.open || row.patterned) return null;
    const shape = row.shape;
    if (is<Primitive>(shape)) return plainShape(shape.domain);
    if (is<LibraryType>(shape)) return libraryShape(types, type, shape.family);
    if (is<UnionType>(shape)) return new UnionShape(types.alternativeCount(type), ambiguous(types, type), nullable(types, type));
    if (is<Signature>(shape)) return new FunctionShape();
    if (is<InterfaceType>(shape)) return new ViewShape();
    if (is<RecordType>(shape)) {
        const record = program.recordLayout(type);
        return record === null ? null : new ObjectShape(record.fields, null);
    }
    if (!is<ClassType>(shape)) return null;
    const layout = program.classLayout(type);
    if (layout === null) return null;
    // Packed lanes are immutable between the two copying boundaries.
    const runtime = layout.form.runtime;
    if (runtime !== null && runtime === "simd.Packed") return new HandleShape();
    const category = layout.form.category;
    return category === null || category.same(categoryValue) ? new ObjectShape(layout.fields, layout.form) : new HandleShape();
}

// Whether a value of the type is an object with fields that the program reads itself.
export function plain(program: Program, type: TypeId): boolean {
    const shape = shapeOf(program, type);
    return shape !== null && is<ObjectShape>(shape);
}

// The JavaScript form of each closed type of a program.
export class Shapes {
    private rows: List<Shape | null>;
    private forms: List<Form>;

    constructor(program: Program) {
        this.rows = createList<Shape | null>();
        this.forms = createList<Form>();
        const count = program.types.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = new Id<TypeRow>(position);
            appendRow(this.rows, shapeOf(program, type));
            appendRow(this.forms, formOf(program.types.at(type).shape));
        }
    }

    // Whether the program has values of this type.
    closed(type: TypeId): boolean { return rowAt(this.rows, type.position) !== null; }

    at(type: TypeId): Shape {
        const shape = rowAt(this.rows, type.position);
        if (shape === null) throw new Error("Expected a closed type");
        return shape;
    }

    object(type: TypeId): ObjectShape {
        const shape = this.at(type);
        if (!is<ObjectShape>(shape)) throw new Error("Expected a class or record");
        return shape;
    }

    form(type: TypeId): Form { return rowAt(this.forms, type.position); }

    // Whether the union carries its payload in a field `value`.
    tagged(type: TypeId): boolean {
        const shape = rowAt(this.rows, type.position);
        return is<UnionShape>(shape) && shape.tagged;
    }

    // Whether the value of this arm is in the field `value`. Absence has no object, and an arm that is a union with tags
    // is the object itself.
    encloses(union: TypeId, arm: TypeId): boolean {
        return this.tagged(union) && !this.tagged(arm) && !this.form(arm).same(formNull);
    }

    nullable(type: TypeId): boolean {
        const shape = this.at(type);
        return is<UnionShape>(shape) ? shape.nullable : this.form(type).same(formNull);
    }
}
