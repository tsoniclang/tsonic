/** [lld]
 * Owns: the rows of such an arrow, and the same rows with the types of an instance
 * Must not: hold an arrow that somebody can call
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { OpenNumber } from "../builtins/open-numbers.js";
import type { TypeId, TypeList, TypeRange } from "../rows/type-rows.js";
import type { Scalar } from "../domains/value.js";

export class ReadInput implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        design();
    }
}

export class ReadField implements ImplicitlyCopyable {
    readonly object: TermId;
    readonly name: string;
    readonly type: TypeId;

    constructor(object: TermId, name: string, type: TypeId) {
        design();
    }
}

export class Written implements ImplicitlyCopyable {
    readonly value: Scalar | OpenNumber | string;
    readonly type: TypeId;

    constructor(value: Scalar | OpenNumber | string, type: TypeId) {
        design();
    }
}

export class Named implements ImplicitlyCopyable {
    readonly name: string;
    readonly first: TermId;
    readonly second: TermId | null;
    readonly type: TypeId;

    constructor(name: string, first: TermId, second: TermId | null, type: TypeId) {
        design();
    }
}

export type Term = ReadInput | ReadField | Written | Named;
export type TermId = Id<Term>;

export function termType(term: Term): TypeId {
    design();
}

export class Quotation implements ImplicitlyCopyable {
    readonly place: NodeId;
    readonly firstInput: uint32;
    readonly inputCount: uint32;
    readonly firstTerm: uint32;
    readonly result: TermId;

    constructor(place: NodeId, firstInput: uint32, inputCount: uint32, firstTerm: uint32, result: TermId) {
        design();
    }
}

export type QuotationId = Id<Quotation>;

export class Quotes implements ImplicitlyCopyable {
    readonly place: NodeId;
    readonly first: QuotationId;
    readonly count: uint32;

    constructor(place: NodeId, first: QuotationId, count: uint32) {
        design();
    }
}

export class ClosedTypes {
    constructor() {
        design();
    }

    has(id: TypeId): boolean {
        design();
    }
    add(this: mut<ClosedTypes>, id: TypeId, type: TypeId): void {
        design();
    }

    type(id: TypeId): TypeId {
        design();
    }
}

export class Quotations {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(id: QuotationId): borrow<Quotation, this> {
        design();
    }
    term(id: TermId): borrow<Term, this> {
        design();
    }
    input(quotation: Quotation, position: uint32): TypeId {
        design();
    }

    termCount(): uint32 {
        design();
    }
    write(this: mut<Quotations>, term: Term): TermId {
        design();
    }

    add(this: mut<Quotations>, place: NodeId, inputs: TypeList, firstTerm: uint32): QuotationId {
        design();
    }

    truncate(this: mut<Quotations>, count: uint32): void {
        design();
    }

    collect(id: QuotationId, types: mut<TypeList>): void {
        design();
    }

    take(this: mut<Quotations>, source: Quotations, id: QuotationId): QuotationId {
        design();
    }

    close(this: mut<Quotations>, id: QuotationId, map: ClosedTypes): QuotationId {
        design();
    }
}

export class QuotedArguments {
    rows: Quotations;

    constructor() {
        design();
    }

    find(place: NodeId, owner: TypeId | null, actuals: TypeRange): Quotes | null {
        design();
    }

    at(place: NodeId, owner: TypeId | null, actuals: TypeRange): Quotes {
        design();
    }

    keep(
        this: mut<QuotedArguments>,
        owner: TypeId | null,
        actuals: TypeRange,
        source: Quotations,
        quotes: Quotes,
    ): void {
        design();
    }

    close(
        this: mut<QuotedArguments>,
        owner: TypeId | null,
        actuals: TypeRange,
        quotes: Quotes,
        map: ClosedTypes,
    ): void {
        design();
    }
}
