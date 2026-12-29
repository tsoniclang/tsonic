/** [lld]
 * Owns: Private forward links from construction through relocation and specialization
 * Excludes: Selected use facts and writer access to proof rows
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { QuotationId } from "../../types/formation/quotations.js";
import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import type { Target } from "../operations/call.js";
import type { OperationId } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import type { PlaceId } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";
import type { ScopeId } from "../storage/marks.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { ExpressionKind } from "./expressions.js";
import type { StatementKind } from "./statements.js";
import type { BindingRef, BodyStamp, ExpressionRef, Phase, Point, ScopeRef, StatementRef } from "./structure.js";

/** [lld] One input at a named position on a parent. */
export class Child implements ImplicitlyCopyable {
    /** [lld] Evaluation owned by the child. */
    readonly expression: ExpressionRef;
    /** [lld] Selected rights at this input. */
    readonly mode: PassingMode;
    /** [lld] Implicit conversion of this completed input before the parent's take, if any. */
    readonly convert: Point | null;
    /** [lld] Point where the parent accepts the result. */
    readonly take: Point;
    /** [lld] Test point on this child if it selects a control path. */
    readonly decision: Point | null;

    constructor(
        expression: ExpressionRef,
        mode: PassingMode,
        take: Point,
        decision: Point | null,
        convert: Point | null,
    ) {
        design();
    }
}

/** [lld] Pair diagnostic origin with ordered semantic phases. */
export class Site {
    /** [lld] Location for diagnostics even after cloning. */
    readonly origin: Origin;
    /** [lld] Phase names indexed by Point.phase. */
    readonly phases: List<Phase>;

    constructor(origin: Origin, phases: owned<List<Phase>>) {
        design();
    }
}

/** [lld] Boundaries kept through substitution before frame evidence exists. */
export class Pause implements ImplicitlyCopyable {
    /** [lld] Start of suspension. */
    readonly suspend: Point;
    /** [lld] Position after delivery. */
    readonly resume: Point;
    /** [lld] Point where closing is handled. */
    readonly close: Point;

    constructor(suspend: Point, resume: Point, close: Point) {
        design();
    }
}

/** [lld] Committed statement before selection. */
export class StatementRow {
    /** [lld] Origin and owned phases. */
    readonly site: Site;
    /** [lld] Named children with private use and pause references. */
    readonly kind: StatementKind<Child, Pause, Point>;

    /** [lld] Original selected destination for Store and Update only. Remains in the proof. */
    readonly destination: PlaceId | null;

    constructor(site: owned<Site>, kind: owned<StatementKind<Child, Pause, Point>>, destination: PlaceId | null) {
        design();
    }
}

/** [lld] Retain typed operands until the generic operation closes. */
export class OpenScalar {
    /** [lld] Symbolic operation to resolve. */
    readonly operation: OpenOperation;
    /** [lld] First typed child. */
    readonly left: Child;
    /** [lld] Second child for binary operations. */
    readonly right: Child | null;

    constructor(operation: OpenOperation, left: Child, right: Child | null) {
        design();
    }
}

/** [lld] A compile-time input. Coverage rejects the row if it reaches publication. */
export class OpenQuotation implements ImplicitlyCopyable {
    /** [lld] Parameter position in a template, selected quotation after substitution. */
    readonly quotation: QuotationId;
    constructor(quotation: QuotationId) {
        design();
    }
}

/** [lld] Committed expression before selection. */
export class ExpressionRow {
    /** [lld] Origin and owned phases. */
    readonly site: Site;
    /** [lld] Result type subject to closure. */
    readonly type: TypeId;
    /** [lld] Executable shape or an operation awaiting substitution. */
    readonly kind: ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation;

    constructor(
        site: owned<Site>,
        type: TypeId,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
    ) {
        design();
    }
}

/** [lld] Associate one source or generated binding with proof storage. */
export class Local implements ImplicitlyCopyable {
    /** [lld] Identity of the binding. */
    readonly binding: BindingRef;
    /** [lld] Declaring statement when present. */
    readonly declaration: StatementRef | null;
    /** [lld] Original spelling when available. */
    readonly name: string | null;
    /** [lld] Scope responsible for this binding. */
    readonly scope: ScopeRef;
    /** [lld] Storage used privately for verification. */
    readonly slot: SlotId;

    constructor(
        binding: BindingRef,
        declaration: StatementRef | null,
        name: string | null,
        scope: ScopeRef,
        slot: SlotId,
    ) {
        design();
    }
}

/** [lld] Relate lexical nesting to verification. */
export class ScopeRow implements ImplicitlyCopyable {
    /** [lld] Current executable scope. */
    readonly scope: ScopeRef;
    /** [lld] Enclosing scope, absent at root. */
    readonly parent: ScopeRef | null;
    /** [lld] Private scope identity used by the verifier. */
    readonly proof: ScopeId;

    constructor(scope: ScopeRef, parent: ScopeRef | null, proof: ScopeId) {
        design();
    }
}

/** [lld] Each operation has exactly one owner and phase. */
export class Link implements ImplicitlyCopyable {
    /** [lld] Semantic point assigned when the operation was made. */
    readonly point: Point;
    /** [lld] Order among operations at that same point. */
    readonly position: uint32;

    constructor(point: Point, position: uint32) {
        design();
    }
}

/** [lld] Transfer the four tables of the completed tree together, before attaching proof links. */
export class StructureRows {
    statements: List<StatementRow>;
    expressions: List<ExpressionRow>;
    bindings: List<Local>;
    scopes: List<ScopeRow>;

    constructor(
        statements: owned<List<StatementRow>>,
        expressions: owned<List<ExpressionRow>>,
        bindings: owned<List<Local>>,
        scopes: owned<List<ScopeRow>>,
    ) {
        design();
    }
}

/** [lld] Sealed executable columns of a single body. */
export class Structure {
    /** [lld] Fresh stamp for all local references. */
    readonly owner: BodyStamp;
    /** [lld] Root sequence even for an empty body. */
    readonly root: StatementRef;
    /** [lld] Statements in reserved reference order. */
    readonly statements: List<StatementRow>;
    /** [lld] Expression evaluations in reserved reference order. */
    readonly expressions: List<ExpressionRow>;
    /** [lld] Local and synthetic storage associations. */
    readonly bindings: List<Local>;
    /** [lld] Scope nesting with proof correspondence. */
    readonly scopes: List<ScopeRow>;
    /** [lld] Forward links indexed by operation identity. */
    readonly links: List<Link>;

    constructor(owner: BodyStamp, root: StatementRef, rows: owned<StructureRows>, links: owned<List<Link>>) {
        design();
    }

    /** [lld] Return the recorded association without searching nearby operations. */
    link(operation: OperationId): Link {
        design();
    }
}
