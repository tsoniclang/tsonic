// The arrows that calls give to `ast` parameters, as rows. No such arrow is run, lowered or kept as a function.
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { type borrow, Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { OpenNumber } from "../builtins/open-numbers.js";
import type { TypeId, TypeList, TypeRange, TypeRow } from "../rows/type-rows.js";
import type { Scalar } from "../domains/value.js";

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
    // The arrow. It is the only one with this node in the whole compilation, so it is what a key of an instance keeps.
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

// What a call gives to the `ast` parameters of its function, in their order, as consecutive rows.
export class Quotes implements ImplicitlyCopyable {
    // The first arrow. No other call has it.
    readonly place: NodeId;
    readonly first: QuotationId;
    readonly count: uint32;

    constructor(place: NodeId, first: QuotationId, count: uint32) {
        this.place = place;
        this.first = first;
        this.count = count;
    }
}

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

// What each call gives to its function, by the first arrow, the receiver and the type arguments. The types of the rows follow
// from these. A call in a generic function has rows with open types, and each instance of that function adds closed ones.
export class QuotedArguments {
    rows: Quotations;
    private receivers: PairIndex;
    private calls: PairIndex;
    private quotes: List<Quotes>;

    constructor() {
        this.rows = new Quotations();
        this.receivers = new PairIndex();
        this.calls = new PairIndex();
        this.quotes = createList<Quotes>();
    }

    find(place: NodeId, owner: TypeId | null, actuals: TypeRange): Quotes | null {
        const receiver = this.receivers.lookup(place.position, owner === null ? 0 : owner.position + 1);
        const call = receiver === null ? null : this.calls.lookup(receiver, actuals.domain);
        return call === null ? null : rowAt(this.quotes, call);
    }

    at(place: NodeId, owner: TypeId | null, actuals: TypeRange): Quotes {
        const quotes = this.find(place, owner, actuals);
        if (quotes === null) {
            throw new Error("Missing arrows of a call");
        }
        return quotes;
    }

    // The next rows are those of this key. False if it has rows: a second call with the same key would give the same ones.
    private reserve(this: mut<QuotedArguments>, owner: TypeId | null, actuals: TypeRange, quotes: Quotes): boolean {
        const next = this.receivers.count();
        const receiver =
            this.receivers.insert(quotes.place.position, owner === null ? 0 : owner.position + 1, next) ?? next;
        if (this.calls.insert(receiver, actuals.domain, rowCount(this.quotes)) !== null) {
            return false;
        }
        appendRow(this.quotes, new Quotes(quotes.place, new Id<Quotation>(this.rows.count()), quotes.count));
        return true;
    }

    // What a call in a checked body gives.
    keep(
        this: mut<QuotedArguments>,
        owner: TypeId | null,
        actuals: TypeRange,
        source: Quotations,
        quotes: Quotes,
    ): void {
        if (!this.reserve(owner, actuals, quotes)) {
            return;
        }
        for (let i: uint32 = 0; i < quotes.count; i += 1) {
            this.rows.take(source, new Id<Quotation>(quotes.first.position + i));
        }
    }

    // What the same call gives in an instance of the function around it.
    close(
        this: mut<QuotedArguments>,
        owner: TypeId | null,
        actuals: TypeRange,
        quotes: Quotes,
        map: ClosedTypes,
    ): void {
        if (!this.reserve(owner, actuals, quotes)) {
            return;
        }
        for (let i: uint32 = 0; i < quotes.count; i += 1) {
            this.rows.close(new Id<Quotation>(quotes.first.position + i), map);
        }
    }
}
