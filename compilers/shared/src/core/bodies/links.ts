import { move } from "../../platform/core.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../platform/core.js";
import { createList, rowAt, type List } from "../../platform/list.js";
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

export class Child implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly mode: PassingMode;
    readonly take: Point;
    readonly decision: Point | null;
    readonly convert: Point | null;

    constructor(
        expression: ExpressionRef,
        mode: PassingMode,
        take: Point,
        decision: Point | null,
        convert: Point | null,
    ) {
        this.expression = expression;
        this.mode = mode;
        this.take = take;
        this.decision = decision;
        this.convert = convert;
    }
}

export class Site {
    readonly origin: Origin;
    readonly phases: List<Phase>;

    constructor(origin: Origin, phases: owned<List<Phase>>) {
        this.origin = origin;
        this.phases = move(phases);
    }
}

export class Pause implements ImplicitlyCopyable {
    readonly suspend: Point;
    readonly resume: Point;
    readonly close: Point;

    constructor(suspend: Point, resume: Point, close: Point) {
        this.suspend = suspend;
        this.resume = resume;
        this.close = close;
    }
}

export class StatementRow {
    readonly site: Site;
    readonly kind: StatementKind<Child, Pause, Point>;
    readonly destination: PlaceId | null;

    constructor(site: owned<Site>, kind: owned<StatementKind<Child, Pause, Point>>, destination: PlaceId | null) {
        this.destination = destination;
        this.site = move(site);
        this.kind = move(kind);
    }
}

export class OpenScalar {
    readonly operation: OpenOperation;
    readonly left: Child;
    readonly right: Child | null;

    constructor(operation: OpenOperation, left: Child, right: Child | null) {
        this.operation = operation;
        this.left = left;
        this.right = right;
    }
}

export class OpenQuotation implements ImplicitlyCopyable {
    readonly quotation: QuotationId;
    constructor(quotation: QuotationId) {
        this.quotation = quotation;
    }
}

export class ExpressionRow {
    readonly site: Site;
    readonly type: TypeId;
    readonly kind: ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation;

    constructor(
        site: owned<Site>,
        type: TypeId,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
    ) {
        this.site = move(site);
        this.type = type;
        this.kind = move(kind);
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
        this.binding = binding;
        this.declaration = declaration;
        this.name = name;
        this.scope = scope;
        this.slot = slot;
    }
}

export class ScopeRow implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly parent: ScopeRef | null;
    readonly proof: ScopeId;

    constructor(scope: ScopeRef, parent: ScopeRef | null, proof: ScopeId) {
        this.scope = scope;
        this.parent = parent;
        this.proof = proof;
    }
}

export class Link implements ImplicitlyCopyable {
    readonly point: Point;
    readonly position: uint32;

    constructor(point: Point, position: uint32) {
        this.point = point;
        this.position = position;
    }
}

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
        this.statements = move(statements);
        this.expressions = move(expressions);
        this.bindings = move(bindings);
        this.scopes = move(scopes);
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

    constructor(owner: BodyStamp, root: StatementRef, rows: owned<StructureRows>, links: owned<List<Link>>) {
        this.owner = owner;
        this.root = root;
        const emptyStatements = createList<StatementRow>();
        const statements = move(rows.statements);
        rows.statements = move(emptyStatements);
        this.statements = move(statements);
        const emptyExpressions = createList<ExpressionRow>();
        const expressions = move(rows.expressions);
        rows.expressions = move(emptyExpressions);
        this.expressions = move(expressions);
        const emptyBindings = createList<Local>();
        const bindings = move(rows.bindings);
        rows.bindings = move(emptyBindings);
        this.bindings = move(bindings);
        const emptyScopes = createList<ScopeRow>();
        const scopes = move(rows.scopes);
        rows.scopes = move(emptyScopes);
        this.scopes = move(scopes);
        this.links = move(links);
    }

    link(operation: OperationId): Link {
        return rowAt(this.links, operation.position);
    }
}
