import type { BodyRows } from "../core/bodies/body.js";
import type { OperationId } from "../core/operations/operation.js";
import type { Reports } from "../diagnostics/reports.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { kindBoolean } from "../types/domains/domains.js";
import type { TypeId } from "../types/rows/type-rows.js";
import type { Scalar } from "../types/domains/value.js";

// What is known of a truth value before the program runs. Each of the two values that it can have is one bit.
export const unwritten: uint32 = 0;
export const surelyTrue: uint32 = 1;
export const surelyFalse: uint32 = 2;
export const undecided: uint32 = 3;

export function truthOf(value: Scalar): uint32 {
    if (!value.kind.same(kindBoolean)) {
        return undecided;
    }
    return value.bits.word3 === 0 ? surelyFalse : surelyTrue;
}

// The answer of a test, and the members that are left with each answer. Null stands for all members that the place can have.
export class Division implements ImplicitlyCopyable {
    readonly truth: uint32;
    readonly yes: TypeId | null;
    readonly no: TypeId | null;

    constructor(truth: uint32, yes: TypeId | null, no: TypeId | null) {
        this.truth = truth;
        this.yes = yes;
        this.no = no;
    }
}

// Answers with the closed types of one application.
export interface Question {
    // Whether there are closed types. Without them nothing has to be kept about a place.
    closed(): boolean;
    // `left` is what earlier tests have left at the place. Null if the work is refused.
    test(this: mut<this>, rows: BodyRows, id: OperationId, left: TypeId | null, reports: mut<Reports>): Division | null;
    // The value of a type parameter that stands for one. Null if it has none.
    term(this: mut<this>, term: TypeId, reports: mut<Reports>): Scalar | string | null;
    // The name of a field of a class or a record.
    field(type: TypeId, position: uint32): string;
    // Whether a value of the type has one member only. A change of such a value leaves the union around it as it is.
    single(this: mut<this>, type: TypeId, reports: mut<Reports>): boolean;
    // The type with the arguments of the application.
    close(this: mut<this>, type: TypeId, reports: mut<Reports>): TypeId | null;
    union(this: mut<this>, left: TypeId, right: TypeId, reports: mut<Reports>): TypeId | null;
    // The members that both have. The second one if there are none.
    common(this: mut<this>, path: TypeId, end: TypeId, reports: mut<Reports>): TypeId;
    // False if the work is refused.
    admit(work: uint32, reports: mut<Reports>): boolean;
}
