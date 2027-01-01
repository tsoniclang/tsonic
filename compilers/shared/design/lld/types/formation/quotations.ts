/** [lld]
 * Owns: checked arrow trees, named references and the ordered arguments of each selected call.
 * Intern trees by typed input positions, literals, field names, operators and child links relative to the
 * start of the tree. Source positions serve diagnostics. A forwarded parameter denotes its enclosing
 * argument until projection. Intern the complete ordered list after replacing parameters and closing types.
 * Use hashes to find candidate trees and tuples. Compare their contents before sharing any entry.
 * Keep the arrow of each use separate from its structural key. A forwarded input inherits the caller's arrow.
 * Must not: hold an arrow that somebody can call
 */

import { design } from "../../design.js";
import type { List } from "../../platform/list.js";
import { Id } from "../../base/identity/id.js";
import { type owned, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId, NodeList } from "../../syntax/nodes/node.js";
import type { OpenNumber } from "../builtins/open-numbers.js";
import { Quotes } from "../rows/type-rows.js";
import type { TypeId, TypeList } from "../rows/type-rows.js";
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

    constructor(object: TermId, name: owned<string>, type: TypeId) {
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

    constructor(name: owned<string>, first: TermId, second: TermId | null, type: TypeId) {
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

/** [lld] A position among the quotation parameters of the enclosing callable. */
export class QuoteSlot implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }
}

export type QuoteRef = QuotationId | QuoteSlot;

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

    /** [lld] Publish a checked tree, retaining one row for equivalent trees. */
    intern(this: mut<QuotedArguments>, source: Quotations, id: QuotationId): QuotationId {
        design();
    }

    bind(this: mut<QuotedArguments>, declaration: NodeId, id: QuotationId): void {
        design();
    }

    named(declaration: NodeId): QuotationId | null {
        design();
    }

    pack(this: mut<QuotedArguments>, inputs: List<QuoteRef>, places: NodeList): Quotes {
        design();
    }

    place(quotes: Quotes, position: uint32): NodeId {
        design();
    }

    at(quotes: Quotes, position: uint32): QuoteRef {
        design();
    }

    close(this: mut<QuotedArguments>, enclosing: Quotes | null, quotes: Quotes, map: ClosedTypes): Quotes {
        design();
    }
}
