// The objects of an AST, one level deep. They have the layout that the source of the language gives to its classes.
import { Id } from "../base/id.js";
import { domainUInt32 } from "../names/standard.js";
import { NumericBits } from "../platform/bits.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { type List, rowAt, rowCount } from "../platform/list.js";
import { unitLength } from "../platform/strings.js";
import { type Construction, type DescribedClass, DescribedField, type DescribedInput, type DescribedUnion } from "../types/described.js";
import { type Kind, kindArray, kindBoolean, kindList, kindMap, kindNominal, kindRecord, kindString, kindUnion, numeric } from "../types/domains.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import type { Account } from "./account.js";
import { zeroOf } from "./constants.js";
import type { Machine } from "./machine.js";
import type { Source } from "./source.js";
import { Cell, type ObjectId, type ObjectMark, plainCell, TextValue, type Value } from "./value.js";

class Place {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

function placeIn(source: Source, type: TypeId, name: string): Place {
    const fields = source.fieldsOf(type);
    if (fields === null) throw new Error("Expected a class of the language");
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        const field = source.field(fields, position);
        if (field.name === name) return new Place(position, field.type);
    }
    throw new Error("Missing field in the source of the language");
}

// The class with this name among the members of a union.
function memberOf(source: Source, union: TypeId, name: string): TypeId {
    for (let position: uint32 = 0; position < source.types().alternativeCount(union); position += 1) {
        const member = source.types().alternative(union, position);
        if (source.types().kind(member).same(kindNominal) && source.className(member) === name) return member;
    }
    throw new Error("Missing class in the source of the language");
}

function number(value: uint32): Scalar { return Scalar.number(domainUInt32, new NumericBits(0, value)); }

// One object of a class of the language, while its fields are filled. Null results come from an account that is empty.
class Node {
    readonly type: TypeId;
    readonly object: ObjectId;

    constructor(type: TypeId, object: ObjectId) {
        this.type = type;
        this.object = object;
    }

    put(machine: mut<Machine>, source: Source, name: string, cell: Cell): void {
        machine.memory.write(this.object, placeIn(source, this.type, name).position, cell);
    }

    text(machine: mut<Machine>, source: Source, account: mut<Account>, name: string, text: string): boolean {
        if (!account.takeText(unitLength(text))) return false;
        this.put(machine, source, name, plainCell(new TextValue(text)));
        return true;
    }

    reference(machine: mut<Machine>, source: Source, account: mut<Account>, name: string, subject: TypeId): boolean {
        const cell = referenceTo(machine, source, account, placeIn(source, this.type, name).type, subject);
        if (cell === null) return false;
        this.put(machine, source, name, cell);
        return true;
    }

    // An empty list of this length.
    list(machine: mut<Machine>, source: Source, account: mut<Account>, name: string, count: uint32): Node | null {
        if (!account.takeObject(count)) return null;
        const list = machine.memory.open(count);
        this.put(machine, source, name, plainCell(list));
        return new Node(source.types().argument(placeIn(source, this.type, name).type, 0), list);
    }
}

function create(machine: mut<Machine>, source: Source, account: mut<Account>, type: TypeId): Node | null {
    const fields = source.fieldsOf(type);
    if (fields === null) throw new Error("Expected a class of the language");
    return account.takeObject(fields.count) ? new Node(type, machine.memory.make(fields.count)) : null;
}

// The only field of a reference has the number of the type.
function referenceTo(machine: mut<Machine>, source: Source, account: mut<Account>, type: TypeId, subject: TypeId): Cell | null {
    const node = create(machine, source, account, type);
    if (node === null) return null;
    machine.memory.write(node.object, 0, plainCell(number(subject.position)));
    return plainCell(node.object);
}

export function referenced(machine: Machine, value: Value | null): TypeId {
    if (!is<Id<ObjectMark>>(value)) throw new Error("Expected a reference to a type");
    const content = machine.memory.read(value, 0).value;
    if (!is<Scalar>(content)) throw new Error("Expected the number of a type");
    return new Id<TypeRow>(content.bits.low);
}

function field(machine: mut<Machine>, source: Source, account: mut<Account>, type: TypeId, row: DescribedField): Node | null {
    const node = create(machine, source, account, type);
    if (node === null || !node.text(machine, source, account, "name", row.name)) return null;
    return node.reference(machine, source, account, "type", row.type) ? move(node) : null;
}

// The list has a place for each of them. It is null if the account was empty before.
function fields(machine: mut<Machine>, source: Source, account: mut<Account>, list: Node | null, rows: List<DescribedField>): boolean {
    if (list === null) return false;
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row: DescribedField = rowAt(rows, position);
        const item = field(machine, source, account, list.type, row);
        if (item === null) return false;
        machine.memory.write(list.object, position, plainCell(item.object));
    }
    return true;
}

function record(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, subject: TypeId): boolean {
    const count = source.types().argumentCount(subject);
    const list = node.list(machine, source, account, "fields", count);
    if (list === null) return false;
    for (let position: uint32 = 0; position < count; position += 1) {
        const name = source.types().fieldName(subject, position);
        const item = field(machine, source, account, list.type, new DescribedField(name, source.types().argument(subject, position)));
        if (item === null) return false;
        machine.memory.write(list.object, position, plainCell(item.object));
    }
    return true;
}

function union(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, row: DescribedUnion): boolean {
    const list = node.list(machine, source, account, "members", rowCount(row.members));
    if (list === null) return false;
    for (let position: uint32 = 0; position < rowCount(row.members); position += 1) {
        const cell = referenceTo(machine, source, account, list.type, rowAt(row.members, position));
        if (cell === null) return false;
        machine.memory.write(list.object, position, cell);
    }
    node.put(machine, source, "absent", plainCell(Scalar.logical(row.absent)));
    return true;
}

function construction(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, row: DescribedClass): boolean {
    const type = placeIn(source, node.type, "construction").type;
    const written: borrow<Construction | null> = row.construction;
    if (written === null) {
        const nothing = zeroOf(source.types(), type);
        if (nothing === null) throw new Error("Expected a type with null");
        node.put(machine, source, "construction", nothing);
        return true;
    }
    const arm = memberOf(source, type, "ConstructorAst");
    const inner = create(machine, source, account, arm);
    if (inner === null) return false;
    const inputs = inner.list(machine, source, account, "inputs", rowCount(written.inputs));
    if (inputs === null) return false;
    for (let position: uint32 = 0; position < rowCount(written.inputs); position += 1) {
        const input: DescribedInput = rowAt(written.inputs, position);
        const item = field(machine, source, account, inputs.type, new DescribedField(input.name, input.type));
        if (item === null) return false;
        item.put(machine, source, "owned", plainCell(Scalar.logical(input.owned)));
        machine.memory.write(inputs.object, position, plainCell(item.object));
    }
    const missing = inner.list(machine, source, account, "missing", rowCount(written.missing));
    if (!fields(machine, source, account, missing, written.missing)) return false;
    node.put(machine, source, "construction", new Cell(inner.object, arm));
    return true;
}

function classNode(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, subject: TypeId): boolean {
    const row: borrow<DescribedClass> = source.descriptions().classOf(subject);
    const list = node.list(machine, source, account, "fields", rowCount(row.fields));
    if (!fields(machine, source, account, list, row.fields)) return false;
    if (!construction(machine, source, account, node, row)) return false;
    node.put(machine, source, "hidden", plainCell(Scalar.logical(row.flags.hidden)));
    node.put(machine, source, "drop", plainCell(Scalar.logical(row.flags.drop)));
    node.put(machine, source, "finish", plainCell(Scalar.logical(row.flags.finish)));
    return true;
}

function fill(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, subject: TypeId): boolean {
    const kind = source.types().kind(subject);
    if (kind.same(kindNominal)) return classNode(machine, source, account, node, subject);
    if (kind.same(kindUnion)) return union(machine, source, account, node, source.descriptions().unionOf(subject));
    if (kind.same(kindRecord)) return record(machine, source, account, node, subject);
    if (kind.same(kindMap)) {
        return node.reference(machine, source, account, "key", source.types().argument(subject, 0))
            && node.reference(machine, source, account, "value", source.types().argument(subject, 1));
    }
    if (kind.same(kindArray)) {
        const length = source.types().size(source.types().extent(subject));
        if (length === null) throw new Error("Open array length");
        node.put(machine, source, "length", plainCell(number(length)));
    }
    if (kind.same(kindArray) || kind.same(kindList)) {
        return node.reference(machine, source, account, "element", source.types().argument(subject, 0));
    }
    return node.text(machine, source, account, "name", basicName(kind));
}

function basicName(kind: Kind): string {
    const domain = numeric(kind);
    if (domain !== null) return domain.name;
    return kind.same(kindString) ? "string" : kind.same(kindBoolean) ? "boolean" : "null";
}

function nameOf(source: Source, subject: TypeId): string {
    const kind = source.types().kind(subject);
    if (kind.same(kindNominal)) return "ClassType";
    if (kind.same(kindUnion)) return "UnionType";
    if (kind.same(kindRecord)) return "RecordType";
    if (kind.same(kindMap)) return "MapType";
    if (kind.same(kindArray)) return "ArrayType";
    return kind.same(kindList) ? "ListType" : "BasicType";
}

// The node of a type as a value of `result`. Null if the account does not have enough.
export function describe(machine: mut<Machine>, source: Source, account: mut<Account>, result: TypeId, subject: TypeId): Cell | null {
    const arm = memberOf(source, result, nameOf(source, subject));
    const node = create(machine, source, account, arm);
    if (node === null) return null;
    return fill(machine, source, account, node, subject) ? new Cell(node.object, arm) : null;
}
