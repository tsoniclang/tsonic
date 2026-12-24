// The arrows that calls give to `ast` parameters, as rows. No such arrow is run, lowered or kept as a function.
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { OpenNumber } from "./open-numbers.js";
import type { TypeId, TypeList, TypeRow } from "./type-rows.js";
import type { Scalar } from "./value.js";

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
    if (is<ReadInput>(term)) return term.type;
    if (is<ReadField>(term)) return term.type;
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

// What a call gives to the `ast` parameters of its function, in their order. Consecutive rows of the body of the caller.
export class Quotes implements ImplicitlyCopyable {
    readonly first: QuotationId;
    readonly count: uint32;

    constructor(first: QuotationId, count: uint32) {
        this.first = first;
        this.count = count;
    }
}

// From the types of a template to those of an instance.
export interface TypeMap {
    type(id: TypeId): TypeId;
}

// The terms of one quotation when they get other numbers.
class Moved {
    private readonly from: uint32;
    private readonly to: uint32;

    constructor(from: uint32, to: uint32) {
        this.from = from;
        this.to = to;
    }

    private id(id: TermId): TermId { return new Id<Term>(id.position - this.from + this.to); }

    term(term: Term, type: TypeId): Term {
        if (is<ReadInput>(term)) return new ReadInput(term.position, type);
        if (is<ReadField>(term)) return new ReadField(this.id(term.object), term.name, type);
        if (is<Written>(term)) return new Written(term.value, type);
        return new Named(term.name, this.id(term.first), term.second === null ? null : this.id(term.second), type);
    }
}

// The rows of one body, whose types can be open, or the closed ones of a program.
export class Quotations {
    private rows: Arena<Quotation>;
    private terms: Arena<Term>;
    private inputs: IdList<TypeRow>;

    constructor() {
        this.rows = new Arena<Quotation>();
        this.terms = new Arena<Term>();
        this.inputs = new IdList<TypeRow>();
    }

    count(): uint32 { return this.rows.count(); }
    at(id: QuotationId): Quotation { return this.rows.at(id); }
    term(id: TermId): Term { return this.terms.at(id); }
    input(quotation: Quotation, position: uint32): TypeId { return this.inputs.at(quotation.firstInput + position); }

    termCount(): uint32 { return this.terms.count(); }
    write(this: mut<Quotations>, term: Term): TermId { return this.terms.add(term); }

    // The terms from `firstTerm` to the last one that was written are those of the quotation.
    add(this: mut<Quotations>, place: NodeId, inputs: TypeList, firstTerm: uint32): QuotationId {
        const first = this.inputs.count();
        for (let position: uint32 = 0; position < inputs.count(); position += 1) this.inputs.append(inputs.at(position));
        const result = new Id<Term>(this.terms.count() - 1);
        return this.rows.add(new Quotation(place, first, inputs.count(), firstTerm, result));
    }

    // Only what an attempt to type a call wrote is taken back.
    truncate(this: mut<Quotations>, count: uint32): void {
        while (this.rows.count() > count) {
            const row: Quotation = this.rows.pop();
            this.inputs.truncate(row.firstInput);
            while (this.terms.count() > row.firstTerm) this.terms.pop();
        }
    }

    // Every type in the rows of the quotation, some of them more than once.
    collect(id: QuotationId, types: mut<TypeList>): void {
        const quotation = this.at(id);
        for (let position: uint32 = 0; position < quotation.inputCount; position += 1) types.append(this.input(quotation, position));
        for (let position = quotation.firstTerm; position <= quotation.result.position; position += 1) {
            types.append(termType(this.term(new Id<Term>(position))));
        }
    }

    // The quotation of a template with the types of an instance.
    close(this: mut<Quotations>, source: Quotations, id: QuotationId, map: TypeMap): QuotationId {
        const quotation = source.at(id);
        let inputs = new IdList<TypeRow>();
        for (let position: uint32 = 0; position < quotation.inputCount; position += 1) inputs.append(map.type(source.input(quotation, position)));
        const start = this.terms.count();
        const moved = new Moved(quotation.firstTerm, start);
        for (let position = quotation.firstTerm; position <= quotation.result.position; position += 1) {
            const term = source.term(new Id<Term>(position));
            this.write(moved.term(term, map.type(termType(term))));
        }
        return this.add(quotation.place, inputs, start);
    }
}
