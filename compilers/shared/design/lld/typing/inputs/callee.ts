import type { Subject, ScopeId } from "../../types/formation/bounds.js";
/** [lld]
 * Determine the first explicit argument from the supplied syntax, independently
 * of whether this is a class use. Preserve each argument site through inference.
 * Only a call may defer missing arguments to inference. Complete a class application with the signature substitutions.
 * Reduce projected conditions before deriving an omitted argument by equality.
 * Keep the selected declaration's template independent of this occurrence.
 * A completed substitution that fails a premise can still supply its
 * parameter types for grading in a ranking trial. Keep the finding in
 * the trial so the candidate cannot win. A committed call requires
 * every premise, and stopped work never supplies a signature.
 * Discover result claims from the projected promise of an applied constructor.
 * Apply an unapplied constructor to its arbitrary entries for discovery and
 * signature projection. Exclude entry-dependent signatures before ranking.
 * Owns: Bind written arguments to a declaration, check its restrictions on the completed solution and read the single
 *   argument of a unary operation
 * Excludes: Storing a body
 * Check each supplied kind against its recursive domain. After inference and defaults, submit each
 * completed predicate to prove. Substitute a finite alternative everywhere the binder occurs. Keep a
 * constructor-wide supplier demand distinct from proof of the result on one applied type.
 */

import type { TypeRange } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type CallableHeader } from "../../signatures/types/publication.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type TypeId, type TypeList, type TypeRow } from "../../types/rows/type-rows.js";
import type { ExpressionId } from "../rows/expressions.js";
import type { Context } from "../context/context.js";
import { Selected, type Requirement } from "../rows/targets.js";
import { type ValueBinding } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Siblings } from "../../syntax/nodes/children.js";

export class Argument implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId, index: uint32) {
        design();
    }

    check(context: mut<Context>, actual: TypeId, site: NodeId, binder: NodeId, reports: mut<Reports>): TypeId | null {
        design();
    }
}

export class WrittenArguments implements ImplicitlyCopyable {
    constructor(declaration: DeclarationId, supplied: NodeId, constructing: boolean) {
        design();
    }

    admitted(context: Context, reports: mut<Reports>): boolean {
        design();
    }

    read(context: mut<Context>, reports: mut<Reports>): IdList<TypeRow> | null {
        design();
    }
}

export function constructed(
    context: mut<Context>,
    id: DeclarationId,
    type: TypeId,
    target: NodeId,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

export class NamedClass implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly type: TypeId;
    readonly closed: boolean;

    constructor(owner: DeclarationId, type: TypeId, closed: boolean) {
        design();
    }
}

export function classNamed(context: Context, value: ValueBinding): NamedClass | null {
    design();
}

export class BoundPattern implements ImplicitlyCopyable {
    readonly slot: uint32;
    readonly pattern: TypeId;

    constructor(slot: uint32, pattern: TypeId) {
        design();
    }
}

// [lld] Keep proof operations in the input layer. Inference receives only
// [lld] the bindings of this projection, in the requested order.
// [lld] Preserve the operand's evidence across reduction. A successful query with no
// [lld] captures proves the requested conversion without selecting a concrete supplier.
export class Projection implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly predicate: TypeId;
    readonly captures: TypeRange;
    readonly site: NodeId;

    constructor(subject: Subject, predicate: TypeId, captures: TypeRange, site: NodeId) {
        design();
    }
}

/** [lld] Complete supplied alias arguments with the same defaults as an ordinary type use. */
export function aliasArguments(
    context: mut<Context>,
    owner: DeclarationId,
    supplied: NodeId | null,
    node: NodeId,
    reports: mut<Reports>,
): TypeList | null {
    design();
}

export function checkInput(context: mut<Context>, request: Projection, reports: mut<Reports>): TypeRange | null {
    design();
}

// [lld] Enumerate only complete interface heads entailed by this subject.
// [lld] Retain the applied interface, including its arguments. Two independent
// [lld] claims in a compound condition can share a source location.
export function memberClaims(context: mut<Context>, subject: Subject, site: NodeId, reports: mut<Reports>): TypeList {
    design();
}
export function projectMember(
    context: mut<Context>,
    receiver: TypeId,
    contract: TypeId,
    method: DeclarationId,
    reports: mut<Reports>,
): Requirement | null {
    design();
}

/** [lld] A solved slot keeps its diagnostic site and the common evidence of its direct operands.
 * Written types and nested occurrences receive no extra permission. The evidence is for checking
 * the argument only. It is never part of the applied signature, the instance key or a result. */
export class Inferred implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly scope: ScopeId | null;

    constructor(site: NodeId, scope: ScopeId | null) {
        design();
    }
}

export class Callee implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly owner: TypeId | null;
    readonly header: CallableHeader;
    readonly bound: TypeId | null;

    constructor(
        declaration: DeclarationId,
        owner: TypeId | null,
        header: CallableHeader,
        bound: TypeId | null,
        supplied: NodeId | null,
    ) {
        design();
    }

    select(
        context: mut<Context>,
        node: NodeId,
        receiver: ExpressionId | null,
        reports: mut<Reports>,
    ): Selected | PartialCall | null {
        design();
    }

    bounded(context: mut<Context>, actuals: TypeList, site: Span, reports: mut<Reports>): List<BoundPattern> {
        design();
    }

    apply(
        context: mut<Context>,
        node: NodeId,
        actuals: TypeList,
        inferred: List<Inferred> | null,
        reports: mut<Reports>,
    ): Selected | null {
        design();
    }
}

export class PartialCall implements ImplicitlyCopyable {
    readonly callee: Callee;
    readonly pattern: Selected;
    readonly written: uint32;
    readonly receiver: ExpressionId | null;
    readonly claims: boolean;

    constructor(callee: Callee, pattern: Selected, written: uint32, receiver: ExpressionId | null, claims: boolean) {
        design();
    }

    bounds(context: mut<Context>, node: NodeId, reports: mut<Reports>): List<BoundPattern> {
        design();
    }

    withClaims(): PartialCall {
        design();
    }

    input(context: Context, position: uint32): TypeId {
        design();
    }
}

export class SuppliedReceiver implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly value: ExpressionId;

    constructor(node: NodeId, value: ExpressionId) {
        design();
    }
}

export class CallArguments implements ImplicitlyCopyable {
    readonly inputs: Siblings;
    readonly supplied: NodeId | null;
    readonly like: DeclarationId | null;
    readonly base: SuppliedReceiver | null;
    readonly quoted: uint32;

    constructor(
        inputs: Siblings,
        supplied: NodeId | null,
        like: DeclarationId | null,
        quoted: uint32,
        base: SuppliedReceiver | null,
    ) {
        design();
    }
}

export function lastSpread(syntax: Syntax, call: NodeId, inputs: Siblings): NodeId | null {
    design();
}

export function refuseSpread(
    syntax: Syntax,
    call: NodeId,
    inputs: Siblings,
    site: NodeId | null,
    reports: mut<Reports>,
): boolean {
    design();
}

export function wrongCount(bindings: Bindings, id: DeclarationId, call: NodeId, inputs: Siblings): Finding | null {
    design();
}

export function sameQuotes(bindings: Bindings, id: DeclarationId, like: DeclarationId | null, count: uint32): boolean {
    design();
}

export function typeCount(
    syntax: Syntax,
    site: NodeId,
    list: NodeId | null,
    expected: uint32,
    reports: mut<Reports>,
): boolean {
    design();
}
