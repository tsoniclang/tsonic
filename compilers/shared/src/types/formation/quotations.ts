// The arrows that calls give to `ast` parameters, as rows. No such arrow is run, lowered or kept as a function.
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { OpenNumber } from "../builtins/open-numbers.js";
import { Quotes } from "../rows/type-rows.js";
import type { TypeId, TypeList, TypeRow } from "../rows/type-rows.js";
import { Scalar } from "../domains/value.js";

export class ReadInput implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

export class ReadField implements ImplicitlyCopyable {
    readonly object: TermId;
    readonly name: string;
    readonly type: TypeId;

    constructor(object: TermId, name: string, type: TypeId) {
        this.object = object;
        this.name = name;
        this.type = type;
    }
}

// An open number belongs to a type parameter. Its value is the one that it has in `type`, which is closed in an instance.
export class Written implements ImplicitlyCopyable {
    readonly value: Scalar | OpenNumber | string;
    readonly type: TypeId;

    constructor(value: Scalar | OpenNumber | string, type: TypeId) {
        this.value = value;
        this.type = type;
    }
}

// Every operation of an AST has one input or two.
export class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly first: TermId;
    readonly second: TermId | null;
    readonly type: TypeId;

    constructor(name: string, first: TermId, second: TermId | null, type: TypeId) {
        this.name = name;
        this.first = first;
        this.second = second;
        this.type = type;
    }
}

export type Term = ReadInput | ReadField | Written | Named;
export type TermId = Id<Term>;

export function termType(term: Term): TypeId {
    if (is<ReadInput>(term)) {
        return term.type;
    }
    if (is<ReadField>(term)) {
        return term.type;
    }
    return is<Written>(term) ? term.type : term.type;
}

// A term stands behind the terms that it reads. So those of one quotation are consecutive, and the last one is the result.
export class Quotation implements ImplicitlyCopyable {
    // The original arrow, for diagnostics.
    readonly place: NodeId;
    readonly firstInput: uint32;
    readonly inputCount: uint32;
    readonly firstTerm: uint32;
    readonly result: TermId;

    constructor(place: NodeId, firstInput: uint32, inputCount: uint32, firstTerm: uint32, result: TermId) {
        this.place = place;
        this.firstInput = firstInput;
        this.inputCount = inputCount;
        this.firstTerm = firstTerm;
        this.result = result;
    }
}

export type QuotationId = Id<Quotation>;

export class QuoteSlot implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}

export type QuoteRef = QuotationId | QuoteSlot;

// From the types of a template to those of an instance.
export class ClosedTypes {
    private rows: PairIndex;

    constructor() {
        this.rows = new PairIndex();
    }

    has(id: TypeId): boolean {
        return this.rows.lookup(id.position, 0) !== null;
    }
    add(this: mut<ClosedTypes>, id: TypeId, type: TypeId): void {
        this.rows.insert(id.position, 0, type.position);
    }

    type(id: TypeId): TypeId {
        const type = this.rows.lookup(id.position, 0);
        if (type === null) {
            throw new Error("Missing type of an arrow");
        }
        return new Id<TypeRow>(type);
    }
}

// The terms of one quotation when they get other numbers.
class Moved {
    private readonly from: uint32;
    private readonly to: uint32;

    constructor(from: uint32, to: uint32) {
        this.from = from;
        this.to = to;
    }

    private id(id: TermId): TermId {
        return new Id<Term>(id.position - this.from + this.to);
    }

    term(term: Term, type: TypeId): Term {
        if (is<ReadInput>(term)) {
            return new ReadInput(term.position, type);
        }
        if (is<ReadField>(term)) {
            return new ReadField(this.id(term.object), term.name, type);
        }
        if (is<Written>(term)) {
            return new Written(term.value, type);
        }
        return new Named(term.name, this.id(term.first), term.second === null ? null : this.id(term.second), type);
    }
}

// The rows of one body, or those of all calls. Their types can be open.
export class Quotations {
    private rows: Arena<Quotation>;
    private terms: Arena<Term>;
    private inputs: IdList<TypeRow>;

    constructor() {
        this.rows = new Arena<Quotation>();
        this.terms = new Arena<Term>();
        this.inputs = new IdList<TypeRow>();
    }

    count(): uint32 {
        return this.rows.count();
    }
    at(id: QuotationId): borrow<Quotation, this> {
        return this.rows.at(id);
    }
    term(id: TermId): borrow<Term, this> {
        return this.terms.at(id);
    }
    input(quotation: Quotation, position: uint32): TypeId {
        return this.inputs.at(quotation.firstInput + position);
    }

    termCount(): uint32 {
        return this.terms.count();
    }
    write(this: mut<Quotations>, term: Term): TermId {
        return this.terms.add(term);
    }

    // The terms from `firstTerm` to the last one that was written are those of the quotation.
    add(this: mut<Quotations>, place: NodeId, inputs: TypeList, firstTerm: uint32): QuotationId {
        const first = this.inputs.count();
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            this.inputs.append(inputs.at(position));
        }
        const result = new Id<Term>(this.terms.count() - 1);
        return this.rows.add(new Quotation(place, first, inputs.count(), firstTerm, result));
    }

    // Only what an attempt to type a call wrote is taken back.
    truncate(this: mut<Quotations>, count: uint32): void {
        while (this.rows.count() > count) {
            const row: Quotation = this.rows.pop();
            this.inputs.truncate(row.firstInput);
            while (this.terms.count() > row.firstTerm) {
                this.terms.pop();
            }
        }
    }

    // Every type in the rows of the quotation, some of them more than once.
    collect(id: QuotationId, types: mut<TypeList>): void {
        const quotation: Quotation = this.at(id);
        for (let position: uint32 = 0; position < quotation.inputCount; position += 1) {
            types.append(this.input(quotation, position));
        }
        for (let position = quotation.firstTerm; position <= quotation.result.position; position += 1) {
            types.append(termType(this.term(new Id<Term>(position))));
        }
    }

    // The same quotation of another table.
    take(this: mut<Quotations>, source: Quotations, id: QuotationId): QuotationId {
        const quotation = source.at(id);
        let inputs = new IdList<TypeRow>();
        for (let position: uint32 = 0; position < quotation.inputCount; position += 1) {
            inputs.append(source.input(quotation, position));
        }
        const start = this.terms.count();
        const moved = new Moved(quotation.firstTerm, start);
        for (let position = quotation.firstTerm; position <= quotation.result.position; position += 1) {
            const term = source.term(new Id<Term>(position));
            this.write(moved.term(term, termType(term)));
        }
        return this.add(quotation.place, inputs, start);
    }

    // The same quotation of this table once more, with the types of an instance.
    close(this: mut<Quotations>, id: QuotationId, map: ClosedTypes): QuotationId {
        const quotation: Quotation = this.at(id);
        let inputs = new IdList<TypeRow>();
        for (let position: uint32 = 0; position < quotation.inputCount; position += 1) {
            inputs.append(map.type(this.input(quotation, position)));
        }
        const start = this.terms.count();
        const moved = new Moved(quotation.firstTerm, start);
        for (let position = quotation.firstTerm; position <= quotation.result.position; position += 1) {
            const term: Term = this.term(new Id<Term>(position));
            this.write(moved.term(term, map.type(termType(term))));
        }
        return this.add(quotation.place, inputs, start);
    }
}

function sameLiteral(left: Written, right: Written): boolean {
    const a = left.value;
    const b = right.value;
    if (is<Scalar>(a)) {
        return is<Scalar>(b) && a.kind.same(b.kind) && a.bits.same(b.bits);
    }
    if (is<OpenNumber>(a)) {
        return is<OpenNumber>(b) && a.same(b);
    }
    return is<string>(b) && a === b;
}

function sameTerm(a: Term, b: Term, first: uint32, other: uint32): boolean {
    if (!termType(a).same(termType(b))) {
        return false;
    }
    if (is<ReadInput>(a)) {
        return is<ReadInput>(b) && a.position === b.position;
    }
    if (is<ReadField>(a)) {
        return is<ReadField>(b) && a.name === b.name && a.object.position - first === b.object.position - other;
    }
    if (is<Written>(a)) {
        return is<Written>(b) && sameLiteral(a, b);
    }
    if (!is<Named>(b) || a.name !== b.name || a.first.position - first !== b.first.position - other) {
        return false;
    }
    const x = a.second;
    const y = b.second;
    return x === null ? y === null : y !== null && x.position - first === y.position - other;
}

function sameTree(rows: Quotations, a: Quotation, b: Quotation): boolean {
    const last = a.result.position - a.firstTerm;
    if (a.inputCount !== b.inputCount || last !== b.result.position - b.firstTerm) {
        return false;
    }
    for (let i: uint32 = 0; i < a.inputCount; i += 1) {
        if (!rows.input(a, i).same(rows.input(b, i))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i <= last; i += 1) {
        const left = rows.term(new Id<Term>(a.firstTerm + i));
        const right = rows.term(new Id<Term>(b.firstTerm + i));
        if (!sameTerm(left, right, a.firstTerm, b.firstTerm)) {
            return false;
        }
    }
    return true;
}

function sameRef(a: QuoteRef, b: QuoteRef): boolean {
    return is<QuoteSlot>(a) ? is<QuoteSlot>(b) && a.position === b.position : is<Id<Quotation>>(b) && a.same(b);
}

// Source nodes name declarations. The ordered, typed trees alone identify the arguments.
export class QuotedArguments {
    rows: Quotations;
    private names: PairIndex;
    private inputs: List<QuoteRef>;
    private groups: List<Quotes>;

    constructor() {
        this.rows = new Quotations();
        this.names = new PairIndex();
        this.inputs = createList<QuoteRef>();
        this.groups = createList<Quotes>();
    }

    private canonical(this: mut<QuotedArguments>, next: QuotationId): QuotationId {
        const incoming: Quotation = this.rows.at(next);
        for (let i: uint32 = 0; i < next.position; i += 1) {
            const id = new Id<Quotation>(i);
            if (sameTree(this.rows, this.rows.at(id), incoming)) {
                this.rows.truncate(next.position);
                return id;
            }
        }
        return next;
    }

    intern(this: mut<QuotedArguments>, source: Quotations, id: QuotationId): QuotationId {
        const next = this.rows.take(source, id);
        return this.canonical(next);
    }

    bind(this: mut<QuotedArguments>, declaration: NodeId, id: QuotationId): void {
        this.names.insert(declaration.position, 0, id.position);
    }

    named(declaration: NodeId): QuotationId | null {
        const position = this.names.lookup(declaration.position, 0);
        return position === null ? null : new Id<Quotation>(position);
    }

    private matches(group: Quotes, inputs: List<QuoteRef>): boolean {
        if (rowCount(inputs) !== group.count) {
            return false;
        }
        for (let i: uint32 = 0; i < group.count; i += 1) {
            if (!sameRef(this.at(group, i), rowAt(inputs, i))) {
                return false;
            }
        }
        return true;
    }

    pack(this: mut<QuotedArguments>, inputs: List<QuoteRef>): Quotes {
        for (let i: uint32 = 0; i < rowCount(this.groups); i += 1) {
            const group: Quotes = rowAt(this.groups, i);
            if (this.matches(group, inputs)) {
                return group;
            }
        }
        const group = new Quotes(rowCount(this.inputs), rowCount(inputs));
        for (let i: uint32 = 0; i < group.count; i += 1) {
            const input: QuoteRef = rowAt(inputs, i);
            appendRow(this.inputs, input);
        }
        appendRow(this.groups, group);
        return group;
    }

    at(quotes: Quotes, position: uint32): QuoteRef {
        if (position >= quotes.count) {
            throw new Error("Missing quotation argument");
        }
        return rowAt(this.inputs, quotes.first + position);
    }

    close(this: mut<QuotedArguments>, enclosing: Quotes | null, quotes: Quotes, map: ClosedTypes): Quotes {
        let inputs = createList<QuoteRef>();
        for (let i: uint32 = 0; i < quotes.count; i += 1) {
            const source = this.at(quotes, i);
            if (is<QuoteSlot>(source)) {
                if (enclosing === null) {
                    throw new Error("No enclosing quotation argument");
                }
                appendRow(inputs, this.at(enclosing, source.position));
            } else {
                const next = this.rows.close(source, map);
                appendRow<QuoteRef>(inputs, this.canonical(next));
            }
        }
        return this.pack(inputs);
    }
}
