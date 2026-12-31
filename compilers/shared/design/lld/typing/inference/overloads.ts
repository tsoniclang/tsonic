import type { Reports } from "../../diagnostics/reports.js";
import type { ExpressionId } from "../rows/expressions.js";
/** [lld]
 * Owns: The candidate declarations of a call. For an operator these are the families of the classes of both operands,
 *   with a shared family once
 * For a closed operator question use the same ordered inputs and canonical key as the direct
 * expression. Visit both nominal heads and count a shared declaration once. Preserve generic
 * method arguments independently of the enclosing class. Do not swap operands, use the
 * requested output as a filter or add an implements clause to the candidate set.
 * Excludes: Comparing candidates
 */

import { design } from "../../design.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Family } from "../../names/declarations/symbol.js";
import { type ImplicitlyCopyable, type uint32, type mut } from "../../platform/core.js";
import { type NumericOperator } from "../../syntax/tokens/operators.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { BoundFamily, type Receiver } from "./interfaces.js";
import type { Context } from "../context/context.js";

export class Candidate implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly receiver: Receiver | null;
    readonly constructed: TypeId | null;

    constructor(declaration: DeclarationId, receiver: Receiver | null, constructed: TypeId | null) {
        design();
    }

    // [lld] Only after both applications succeed, count the same requirement declaration
    // [lld] on the same receiver with one projected signature once. The proving heads
    // [lld] can differ. Keep distinct declarations and distinct signatures separate.
    equivalent(other: Candidate): boolean {
        design();
    }
}

export class LeftOut implements ImplicitlyCopyable {
    readonly first: uint32 | null;
    readonly second: uint32 | null;

    constructor(first: uint32 | null, second: uint32 | null) {
        design();
    }

    none(): boolean {
        design();
    }
}

export class Overloads implements ImplicitlyCopyable {
    readonly missing: LeftOut;

    constructor(
        first: Family | BoundFamily | null,
        second: Family | null,
        receiver: Receiver | null,
        constructed: TypeId | null,
        missing: LeftOut,
    ) {
        design();
    }

    count(): uint32 {
        design();
    }

    choice(bindings: Bindings, rows: TypedRows, position: uint32): Candidate {
        design();
    }

    at(bindings: Bindings, position: uint32): DeclarationId {
        design();
    }
}

/** [lld]
 * Match omitted members and overloads by the defining module and
 * published owner name even when that type has a different local name.
 * Leave the choice of applicable overload to the argument check.
 */
export function leftOutMember(bindings: Bindings, owner: DeclarationId, name: string): uint32 | null {
    design();
}

export function leftOut(bindings: Bindings, declaration: DeclarationId): uint32 | null {
    design();
}

// [lld] Resolve an open computed slot through the same family of
// [lld] projected requirements for ordinary and compound calls.
export function requiredOperation(
    context: mut<Context>,
    rows: mut<TypedRows>,
    left: ExpressionId,
    operator: NumericOperator | null,
    reports: mut<Reports>,
): Overloads | null {
    design();
}

export function operatorOverloads(
    context: Context,
    operator: NumericOperator | null,
    left: TypeId | null,
    right: TypeId | null,
): Overloads | null {
    design();
}

export function fixedInput(context: Context, overloads: Overloads, position: uint32): TypeId | null {
    design();
}
