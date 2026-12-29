/** [lld]
 * Owns: Private forward links from construction through relocation and specialization
 * Excludes: Selected use facts and writer access to proof rows
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { OpenOperation } from "../../types/builtins/open-numbers.js";
import type { Target } from "../operations/call.js";
import type { OperationId } from "../operations/operation.js";
import type { Origin } from "../storage/origin.js";
import type { SlotId } from "../storage/slot.js";
import type { ScopeId } from "../storage/marks.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { ExpressionKind } from "./expressions.js";
import type { StatementKind } from "./statements.js";
import type { BindingRef, BodyStamp, ExpressionRef, Phase, Point, ScopeRef, StatementRef } from "./structure.js";

// The containing field identifies a role. Repeated fields keep source order.

export class Child implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly mode: PassingMode;
    readonly take: Point;
    readonly decision: Point | null;

    constructor(expression: ExpressionRef, mode: PassingMode, take: Point, decision: Point | null) {
        design();
    }
}

export class Site {
    readonly origin: Origin;
    readonly phases: List<Phase>;

    constructor(origin: Origin, phases: owned<List<Phase>>) {
        design();
    }
}

export class Pause implements ImplicitlyCopyable {
    readonly suspend: Point;
    readonly resume: Point;
    readonly close: Point;

    constructor(suspend: Point, resume: Point, close: Point) {
        design();
    }
}

export class StatementRow {
    readonly site: Site;
    readonly kind: StatementKind<Child, Pause>;

    constructor(site: owned<Site>, kind: owned<StatementKind<Child, Pause>>) {
        design();
    }
}

export class OpenScalar {
    readonly operation: OpenOperation;
    readonly left: Child;
    readonly right: Child | null;

    constructor(operation: OpenOperation, left: Child, right: Child | null) {
        design();
    }
}

// An open operator has typed operands in its committed child list. Replace it
// with the selected expression and its phases during substitution.
export class ExpressionRow {
    readonly site: Site;
    readonly type: TypeId;
    readonly kind: ExpressionKind<Child, Target, Pause> | OpenScalar;

    constructor(site: owned<Site>, type: TypeId, kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar>) {
        design();
    }
}

export class Local implements ImplicitlyCopyable {
    readonly binding: BindingRef;
    readonly declaration: StatementRef | null;
    readonly name: string | null;
    readonly scope: ScopeRef;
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

export class ScopeRow implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly parent: ScopeRef | null;
    readonly proof: ScopeId;

    constructor(scope: ScopeRef, parent: ScopeRef | null, proof: ScopeId) {
        design();
    }
}

// Index once by OperationId. Position is the ordinal within this phase.

export class Link implements ImplicitlyCopyable {
    readonly point: Point;
    readonly position: uint32;

    constructor(point: Point, position: uint32) {
        design();
    }
}

export class Structure {
    readonly owner: BodyStamp;
    readonly root: StatementRef;
    readonly statements: List<StatementRow>;
    readonly expressions: List<ExpressionRow>;
    readonly bindings: List<Local>;
    readonly scopes: List<ScopeRow>;
    readonly links: List<Link>;

    constructor(
        owner: BodyStamp,
        root: StatementRef,
        statements: owned<List<StatementRow>>,
        expressions: owned<List<ExpressionRow>>,
        bindings: owned<List<Local>>,
        scopes: owned<List<ScopeRow>>,
        links: owned<List<Link>>,
    ) {
        design();
    }

    link(operation: OperationId): Link {
        design();
    }
}
