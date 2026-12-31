// The objects of an AST: a type one level deep, or a whole quoted arrow. They have the layout of the checked graph schema.
import { Id } from "../../base/identity/id.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import type { Quoted } from "../../core/operations/build.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { unitLength } from "../../platform/strings.js";
import {
    type Construction,
    type DescribedClass,
    DescribedField,
    type DescribedInput,
    type DescribedUnion,
} from "../../types/rows/described.js";
import {
    type Kind,
    kindAbsence,
    kindArray,
    kindBoolean,
    kindChar,
    kindList,
    kindNominal,
    kindRecord,
    kindRefined,
    kindString,
    kindUnion,
    numeric,
} from "../../types/domains/domains.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import {
    Named,
    type Quotation,
    type Quotations,
    ReadField,
    ReadInput,
    type Term,
    type TermId,
    termType,
    Written,
} from "../../types/formation/quotations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { zeroOf } from "../state/constants.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { scalarText } from "./scalars.js";
import { Cell, type ObjectId, type ObjectMark, plainCell, TextValue, type Value } from "../state/value.js";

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
    if (fields === null) {
        throw new Error("Expected a graph class");
    }
    for (let position: uint32 = 0; position < fields.count; position += 1) {
        const field = source.field(fields, position);
        if (field.name === name) {
            return new Place(position, field.type);
        }
    }
    throw new Error("Missing field in the graph schema");
}

// The class with this name among the members of a union.
function memberOf(source: Source, union: TypeId, name: string): TypeId {
    for (let position: uint32 = 0; position < source.types().alternativeCount(union); position += 1) {
        const member = source.types().alternative(union, position);
        if (source.types().kind(member).same(kindNominal) && source.className(member) === name) {
            return member;
        }
    }
    throw new Error("Missing class in the graph schema");
}

function number(value: uint32): Scalar {
    return Scalar.number(domainUInt32, new NumericBits(0, 0, 0, value));
}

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
        if (!account.takeText(unitLength(text))) {
            return false;
        }
        this.put(machine, source, name, plainCell(new TextValue(text)));
        return true;
    }

    reference(machine: mut<Machine>, source: Source, account: mut<Account>, name: string, subject: TypeId): boolean {
        const cell = referenceTo(machine, source, account, placeIn(source, this.type, name).type, subject);
        if (cell === null) {
            return false;
        }
        this.put(machine, source, name, cell);
        return true;
    }

    // An empty list of this length.
    list(machine: mut<Machine>, source: Source, account: mut<Account>, name: string, count: uint32): Node | null {
        if (!account.takeObject(count)) {
            return null;
        }
        const list = machine.memory.open(count);
        this.put(machine, source, name, plainCell(list));
        return new Node(source.types().argument(placeIn(source, this.type, name).type, 0), list);
    }
}

function create(machine: mut<Machine>, source: Source, account: mut<Account>, type: TypeId): Node | null {
    const fields = source.fieldsOf(type);
    if (fields === null) {
        throw new Error("Expected a graph class");
    }
    return account.takeObject(fields.count) ? new Node(type, machine.memory.make(fields.count)) : null;
}

// The only field of a reference has the number of the type.
function referenceTo(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    type: TypeId,
    subject: TypeId,
): Cell | null {
    const node = create(machine, source, account, type);
    if (node === null) {
        return null;
    }
    machine.memory.write(node.object, 0, plainCell(number(subject.position)));
    return plainCell(node.object);
}

export function referenced(machine: Machine, value: Value | null): TypeId {
    if (!is<Id<ObjectMark>>(value)) {
        throw new Error("Expected a reference to a type");
    }
    const content = machine.memory.read(value, 0).value;
    if (!is<Scalar>(content)) {
        throw new Error("Expected the number of a type");
    }
    return new Id<TypeRow>(content.bits.word3);
}

function field(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    type: TypeId,
    row: DescribedField,
): Node | null {
    const node = create(machine, source, account, type);
    if (node === null || !node.text(machine, source, account, "name", row.name)) {
        return null;
    }
    return node.reference(machine, source, account, "type", row.type) ? move(node) : null;
}

// The list has a place for each of them. It is null if the account was empty before.
function fields(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    list: Node | null,
    rows: List<DescribedField>,
): boolean {
    if (list === null) {
        return false;
    }
    for (let position: uint32 = 0; position < rowCount(rows); position += 1) {
        const row: DescribedField = rowAt(rows, position);
        const item = field(machine, source, account, list.type, row);
        if (item === null) {
            return false;
        }
        machine.memory.write(list.object, position, plainCell(item.object));
    }
    return true;
}

function record(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, subject: TypeId): boolean {
    const count = source.types().argumentCount(subject);
    const list = node.list(machine, source, account, "fields", count);
    if (list === null) {
        return false;
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const name = source.types().fieldName(subject, position);
        const item = field(
            machine,
            source,
            account,
            list.type,
            new DescribedField(name, source.types().argument(subject, position)),
        );
        if (item === null) {
            return false;
        }
        machine.memory.write(list.object, position, plainCell(item.object));
    }
    return true;
}

function union(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, row: DescribedUnion): boolean {
    const list = node.list(machine, source, account, "members", rowCount(row.members));
    if (list === null) {
        return false;
    }
    for (let position: uint32 = 0; position < rowCount(row.members); position += 1) {
        const cell = referenceTo(machine, source, account, list.type, rowAt(row.members, position));
        if (cell === null) {
            return false;
        }
        machine.memory.write(list.object, position, cell);
    }
    node.put(machine, source, "absent", plainCell(Scalar.logical(row.absent)));
    return true;
}

function construction(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    node: Node,
    row: DescribedClass,
): boolean {
    const type = placeIn(source, node.type, "construction").type;
    const written: borrow<Construction | null> = row.construction;
    if (written === null) {
        const nothing = zeroOf(source.types(), type);
        if (nothing === null) {
            throw new Error("Expected a type with null");
        }
        node.put(machine, source, "construction", nothing);
        return true;
    }
    const arm = memberOf(source, type, "ConstructorAst");
    const inner = create(machine, source, account, arm);
    if (inner === null) {
        return false;
    }
    const inputs = inner.list(machine, source, account, "inputs", rowCount(written.inputs));
    if (inputs === null) {
        return false;
    }
    for (let position: uint32 = 0; position < rowCount(written.inputs); position += 1) {
        const input: DescribedInput = rowAt(written.inputs, position);
        const item = field(machine, source, account, inputs.type, new DescribedField(input.name, input.type));
        if (item === null) {
            return false;
        }
        item.put(machine, source, "owned", plainCell(Scalar.logical(input.owned)));
        item.put(machine, source, "rest", plainCell(Scalar.logical(input.rest)));
        machine.memory.write(inputs.object, position, plainCell(item.object));
    }
    const missing = inner.list(machine, source, account, "missing", rowCount(written.missing));
    if (!fields(machine, source, account, missing, written.missing)) {
        return false;
    }
    node.put(machine, source, "construction", new Cell(inner.object, arm));
    return true;
}

function classArguments(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    node: Node,
    subject: TypeId,
): boolean {
    const count = source.types().argumentCount(subject);
    const list = node.list(machine, source, account, "arguments", count);
    if (list === null) {
        return false;
    }
    const type = memberOf(source, list.type, "TypeReference");
    const absent = zeroOf(source.types(), list.type);
    if (absent === null) {
        throw new Error("Expected nullable type references");
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const argument = source.types().argument(subject, i);
        if (!source.descriptions().shows(argument)) {
            machine.memory.write(list.object, i, absent);
        } else {
            const cell = referenceTo(machine, source, account, type, argument);
            if (cell === null) {
                return false;
            }
            machine.memory.write(list.object, i, new Cell(cell.value, type));
        }
    }
    return true;
}

function classNode(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, subject: TypeId): boolean {
    const row: borrow<DescribedClass> = source.descriptions().classOf(subject);
    const list = node.list(machine, source, account, "fields", rowCount(row.fields));
    if (!fields(machine, source, account, list, row.fields)) {
        return false;
    }
    if (!construction(machine, source, account, node, row)) {
        return false;
    }
    if (!classArguments(machine, source, account, node, subject)) {
        return false;
    }
    node.put(machine, source, "declaration", plainCell(number(source.types().nominalOwner(subject).position)));
    node.put(machine, source, "hidden", plainCell(Scalar.logical(row.flags.hidden)));
    node.put(machine, source, "drop", plainCell(Scalar.logical(row.flags.drop)));
    node.put(machine, source, "finish", plainCell(Scalar.logical(row.flags.finish)));
    return true;
}

function basicName(kind: Kind): string {
    const domain = numeric(kind);
    if (domain !== null) {
        return domain.name();
    }
    if (kind.same(kindChar)) {
        return "char";
    }
    if (kind.same(kindString)) {
        return "string";
    }
    if (kind.same(kindBoolean)) {
        return "boolean";
    }
    if (kind.same(kindAbsence)) {
        return "null";
    }
    throw new Error("No AST shows this kind of type");
}

// An empty node of the class with this name in the union.
function arm(machine: mut<Machine>, source: Source, account: mut<Account>, union: TypeId, name: string): Node | null {
    return create(machine, source, account, memberOf(source, union, name));
}

function sequence(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    result: TypeId,
    subject: TypeId,
): Node | null {
    const list = source.types().kind(subject).same(kindList);
    const node = arm(machine, source, account, result, list ? "ListType" : "ArrayType");
    if (node === null || !node.reference(machine, source, account, "element", source.types().argument(subject, 0))) {
        return null;
    }
    if (list) {
        return move(node);
    }
    const length = source.types().size(source.types().extent(subject));
    if (length === null) {
        throw new Error("Open array length");
    }
    node.put(machine, source, "length", plainCell(number(length)));
    return move(node);
}

function shown(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    result: TypeId,
    subject: TypeId,
): Node | null {
    const kind = source.types().kind(subject);
    if (kind.same(kindNominal)) {
        const node = arm(machine, source, account, result, "ClassType");
        return node !== null && classNode(machine, source, account, node, subject) ? move(node) : null;
    }
    if (kind.same(kindUnion)) {
        const node = arm(machine, source, account, result, "UnionType");
        return node !== null && union(machine, source, account, node, source.descriptions().unionOf(subject))
            ? move(node)
            : null;
    }
    if (kind.same(kindRecord)) {
        const node = arm(machine, source, account, result, "RecordType");
        return node !== null && record(machine, source, account, node, subject) ? move(node) : null;
    }
    if (kind.same(kindList) || kind.same(kindArray)) {
        return sequence(machine, source, account, result, subject);
    }
    if (kind.same(kindRefined)) {
        const refined = arm(machine, source, account, result, "RefinedType");
        const base = source.types().representation(subject);
        return refined !== null && refined.reference(machine, source, account, "base", base) ? move(refined) : null;
    }
    const node = arm(machine, source, account, result, "BasicType");
    return node !== null && node.text(machine, source, account, "name", basicName(kind)) ? move(node) : null;
}

// The node of a type as a value of `result`. Null if the account does not have enough.
export function describe(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    result: TypeId,
    subject: TypeId,
): Cell | null {
    const node = shown(machine, source, account, result, subject);
    return node === null ? null : new Cell(node.object, node.type);
}

function writtenText(source: Source, term: Written): string {
    const value = term.value;
    if (is<string>(value)) {
        return value;
    }
    return scalarText(is<OpenNumber>(value) ? value.value(source.types().numericDomain(term.type)) : value);
}

// The nodes of one quoted arrow. Each term stands behind those that it reads, and each node has one owner.
class Quoting {
    private readonly quotations: borrow<Quotations, quotations>;
    private readonly quotation: Quotation;
    // `ExpressionAst`.
    private readonly union: TypeId;
    private cells: List<Cell>;

    constructor(quotations: Quotations, quotation: Quotation, union: TypeId) {
        this.quotations = quotations;
        this.quotation = quotation;
        this.union = union;
        this.cells = createList<Cell>();
    }

    private cell(id: TermId): Cell {
        return rowAt(this.cells, id.position - this.quotation.firstTerm);
    }

    private named(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, term: Named): boolean {
        const second = term.second;
        const list = node.list(machine, source, account, "inputs", second === null ? 1 : 2);
        if (list === null) {
            return false;
        }
        machine.memory.write(list.object, 0, this.cell(term.first));
        if (second !== null) {
            machine.memory.write(list.object, 1, this.cell(second));
        }
        return node.text(machine, source, account, "name", term.name);
    }

    private part(machine: mut<Machine>, source: Source, account: mut<Account>, node: Node, term: Term): boolean {
        if (is<Named>(term)) {
            return this.named(machine, source, account, node, term);
        }
        if (is<Written>(term)) {
            return node.text(machine, source, account, "text", writtenText(source, term));
        }
        if (is<ReadField>(term)) {
            node.put(machine, source, "object", this.cell(term.object));
            return node.text(machine, source, account, "name", term.name);
        }
        node.put(machine, source, "position", plainCell(number(term.position)));
        return true;
    }

    // The last term is the result.
    result(this: mut<Quoting>, machine: mut<Machine>, source: Source, account: mut<Account>): Cell | null {
        let last: Cell | null = null;
        for (let position = this.quotation.firstTerm; position <= this.quotation.result.position; position += 1) {
            const term = this.quotations.term(new Id<Term>(position));
            const arm = memberOf(source, this.union, termName(term));
            const node = create(machine, source, account, arm);
            if (
                node === null ||
                !this.part(machine, source, account, node, term) ||
                !node.reference(machine, source, account, "type", termType(term))
            ) {
                return null;
            }
            last = new Cell(node.object, arm);
            appendRow(this.cells, last);
        }
        return last;
    }
}

function termName(term: Term): string {
    if (is<ReadInput>(term)) {
        return "InputRead";
    }
    if (is<ReadField>(term)) {
        return "FieldRead";
    }
    return is<Written>(term) ? "WrittenValue" : "OperationAst";
}

// The `FunctionAst` of an arrow. Null if the account does not have enough.
export function quote(machine: mut<Machine>, source: Source, account: mut<Account>, operation: Quoted): Cell | null {
    const node = create(machine, source, account, operation.type);
    if (node === null) {
        return null;
    }
    const quotations: borrow<Quotations> = source.quotations();
    const id = operation.quotation;
    if (!is<Id<Quotation>>(id)) {
        throw new Error("Unresolved quotation input at evaluation");
    }
    const quotation = quotations.at(id);
    const inputs = node.list(machine, source, account, "inputs", quotation.inputCount);
    if (inputs === null) {
        return null;
    }
    for (let position: uint32 = 0; position < quotation.inputCount; position += 1) {
        const cell = referenceTo(machine, source, account, inputs.type, quotations.input(quotation, position));
        if (cell === null) {
            return null;
        }
        machine.memory.write(inputs.object, position, cell);
    }
    let terms = new Quoting(quotations, quotation, placeIn(source, operation.type, "result").type);
    const result = terms.result(machine, source, account);
    if (result === null) {
        return null;
    }
    node.put(machine, source, "result", result);
    return plainCell(node.object);
}
