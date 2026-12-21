import { partition } from "../types/patterns.js";
import type { NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import type { Span } from "../model/span.js";
import { PairIndex } from "../platform/pair-index.js";
import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { NodeKind, Syntax } from "../syntax/tree.js";
import type { Partition, Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization, Split } from "./initialization.js";
import type { LocalFlow } from "./locals.js";
import { type BranchOutcome, Refinement } from "./operations.js";

export class Edges {
    readonly outcome: BranchOutcome;
    readonly refinement: Refinement | null;

    constructor(outcome: BranchOutcome, refinement: Refinement | null) {
        this.outcome = outcome;
        this.refinement = refinement;
    }
}

function edges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types,
    subject: NodeId, partition: Partition, positive: boolean, writes: mut<Initialization>): Edges {
    const whenTrue = positive ? partition.matched : partition.remaining;
    const whenFalse = positive ? partition.remaining : partition.matched;
    const outcome = types.kind(whenTrue) === "Never" ? "Else" : types.kind(whenFalse) === "Never" ? "Then" : "Either";
    const place = writes.locate(syntax, owner, builder.action(syntax.ungroup(subject)));
    return new Edges(outcome, place === null || place.uncertain !== null ? null : new Refinement(place, whenTrue, whenFalse, syntax.span(subject), syntax.span(subject), null));
}

function partitionEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>, test: NodeId,
    composed: Edges | null, writes: mut<Initialization>, reports: mut<Reports>): Edges | null {
    let node = syntax.ungroup(test);
    let positive = true;
    while (syntax.kind(node) === "LogicalNot") {
        positive = !positive;
        node = syntax.ungroup(syntax.child(node, 0));
    }
    const action = builder.action(node);
    if (composed !== null) {
        if (positive) return composed;
        let reversed: Refinement | null = null;
        for (let fact = composed.refinement; fact !== null; fact = fact.next) {
            if (!reports.admitWork("flow", 1, syntax.span(node))) return null;
            reversed = new Refinement(fact.place, fact.whenFalse, fact.whenTrue, fact.falseProof, fact.trueProof, reversed);
        }
        const truth = composed.outcome;
        return new Edges(truth === "Then" ? "Else" : truth === "Else" ? "Then" : truth, reversed);
    }
    if (action !== null && (action.kind === "True" || action.kind === "False")) {
        return new Edges((action.kind === "True") === positive ? "Then" : "Else", null);
    }
    if (action !== null && action.kind === "TypeTest") {
        return edges(syntax, builder, owner, types, syntax.argument(node, 0), action.partition, positive, writes);
    }
    if (action === null || (action.kind !== "Equal" && action.kind !== "NotEqual")) return null;
    const first = syntax.ungroup(syntax.child(node, 0));
    const second = syntax.ungroup(syntax.child(node, 1));
    const left = builder.action(first);
    const right = builder.action(second);
    const testLeft = left !== null && left.kind === "Absence";
    if (!testLeft && (right === null || right.kind !== "Absence")) return null;
    const subject = testLeft ? second : first;
    const read = testLeft ? right : left;
    if (read === null) throw new Error("Missing tested operand");
    const cases = partition(types, read.type, types.primitive("Absence"), reports, syntax.span(node));
    if (cases === null) return null;
    return edges(syntax, builder, owner, types, subject, cases, (action.kind === "Equal") === positive, writes);
}

export function testEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>, test: NodeId,
    composed: Edges | null, locals: mut<LocalFlow>, reports: mut<Reports>): Edges | null {
    const action = builder.action(test);
    if (action === null || types.kind(action.type) !== "Boolean") return null;
    const result = partitionEdges(syntax, builder, owner, types, test, composed, locals.writes, reports);
    if (result !== null || reports.stopped() || !locals.writes.live()) return result;
    const truth = locals.constants().query(syntax, builder, types, test, reports, "Truth");
    if (truth === null) return null;
    return new Edges(truth === true ? "Then" : truth === false ? "Else" : "Either", null);
}

export function applyEdge(writes: mut<Initialization>, types: Types, refinement: Refinement | null, first: boolean,
    site: Span, reports: mut<Reports>): boolean {
    for (let fact = refinement; fact !== null; fact = fact.next) {
        if (!reports.admitWork("flow", 1, site)) return false;
        const type = first ? fact.whenTrue : fact.whenFalse;
        if (types.kind(type) !== "Never") writes.refine(fact.place, type, first ? fact.trueProof : fact.falseProof, site);
    }
    return true;
}

export class ArmOrder implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Unknown arm order");
        this.code = code;
    }

    conditional(): boolean { return this.code === 0; }
    coalescing(): boolean { return this.code === 1; }
    logical(): boolean { return this.code === 2 || this.code === 3; }
    firstWhenTrue(): boolean { return this.code !== 3; }
}

const conditional = new ArmOrder(0);
const coalescing = new ArmOrder(1);
const conjunction = new ArmOrder(2);
const disjunction = new ArmOrder(3);

export function armOrder(kind: NodeKind): ArmOrder | null {
    if (kind === "Conditional") return conditional;
    if (kind === "Coalesce") return coalescing;
    if (kind === "LogicalAnd") return conjunction;
    if (kind === "LogicalOr") return disjunction;
    return null;
}

function allows(outcome: BranchOutcome, truth: boolean): boolean {
    return outcome === "Either" || outcome === (truth ? "Then" : "Else");
}

function evaluated(left: Refinement | null, right: Refinement | null, writes: Initialization, site: Span,
    reports: mut<Reports>): Refinement | null {
    if (left === null) return right;
    const known = new PairIndex();
    for (let fact = right; fact !== null; fact = fact.next) {
        if (!reports.admitWork("flow", 1, site)) return null;
        known.insert(fact.place.id.index(), 0, 0);
    }
    let result = right;
    for (let fact: Refinement | null = left; fact !== null; fact = fact.next) {
        if (!reports.admitWork("flow", 1, site)) return null;
        if (known.lookup(fact.place.id.index(), 0) !== null) continue;
        const current = writes.view(fact.place);
        result = new Refinement(fact.place, current, current, fact.trueProof, fact.falseProof, result);
    }
    return result;
}

function logicalResult(types: mut<Types>, writes: Initialization, and: boolean, evaluatedFacts: Refinement | null,
    right: BranchOutcome, runs: boolean, skips: boolean, site: Span, reports: mut<Reports>): Edges | null {
    const direct = runs && allows(right, and);
    const indirect = runs && allows(right, !and);
    let combined: Refinement | null = null;
    for (let fact = evaluatedFacts; fact !== null; fact = fact.next) {
        if (!reports.admitWork("flow", 1, site)) return null;
        const conditional = and ? fact.whenTrue : fact.whenFalse;
        const negative = and ? fact.whenFalse : fact.whenTrue;
        const skipped = writes.view(fact.place);
        const other = skips && indirect ? types.joinCases(fact.place.storage, negative, skipped, reports, site)
            : indirect ? negative : skipped;
        if (other === null) return null;
        const yes = direct ? conditional : types.primitive("Never");
        const no = skips || indirect ? other : types.primitive("Never");
        combined = new Refinement(fact.place, and ? yes : no, and ? no : yes,
            and ? fact.trueProof : null, and ? null : fact.falseProof, combined);
    }
    const positive = and ? direct : skips || indirect;
    const negative = and ? skips || indirect : direct;
    return new Edges(positive ? negative ? "Either" : "Then" : negative ? "Else" : "Neither", combined);
}

export class ExpressionChoice {
    private readonly live: boolean;
    private readonly split: Split;
    private readonly runs: boolean;
    private readonly test: Refinement | null;
    private readonly site: Span;
    readonly order: ArmOrder;
    private first: boolean;
    private second: boolean;
    private inSecond: boolean;
    result: Edges | null;

    constructor(order: ArmOrder, node: NodeId, site: Span, decision: Edges | null, writes: mut<Initialization>,
        types: Types, reports: mut<Reports>) {
        this.inSecond = false;
        this.result = null;
        this.order = order;
        this.site = site;
        this.live = writes.live();
        this.split = writes.split(node);
        const taken = order.firstWhenTrue();
        this.test = decision === null ? null : decision.refinement;
        this.first = allows(decision === null ? "Either" : decision.outcome, taken);
        this.runs = this.first;
        this.second = allows(decision === null ? "Either" : decision.outcome, !taken);
        writes.enter(this.live && this.first);
        applyEdge(writes, types, this.test, taken, site, reports);
    }

    stop(this: mut<ExpressionChoice>): void {
        if (this.inSecond) this.second = false;
        else this.first = false;
    }

    enabled(): boolean { return this.inSecond ? this.second : this.first; }

    continues(): boolean { return this.first || this.second; }

    delivery(): BranchOutcome {
        // Binary choices visit the right operand on the first edge.
        // The second edge already has the value from the left.
        const left = this.order.conditional() ? this.first : this.second;
        const right = this.order.conditional() ? this.second : this.first;
        return left ? right ? "Either" : "Then" : right ? "Else" : "Neither";
    }

    alternate(this: mut<ExpressionChoice>, writes: mut<Initialization>, types: Types, reports: mut<Reports>): boolean {
        if (!writes.alternate(this.split, this.first, this.site, reports)) return false;
        this.inSecond = true;
        writes.enter(this.live && this.second);
        if (!this.runs && this.order.logical()) return true;
        return applyEdge(writes, types, this.test, !this.order.firstWhenTrue(), this.site, reports);
    }

    finish(this: mut<ExpressionChoice>, syntax: Syntax, builder: BodyBuilder, owner: NodeId, locals: mut<LocalFlow>,
        types: mut<Types>, node: NodeId, composed: Edges | null, reports: mut<Reports>): boolean {
        const writes = locals.writes;
        if (this.order.logical()) {
            const right = testEdges(syntax, builder, owner, types, syntax.child(node, 1), composed, locals, reports);
            if (reports.stopped()) return false;
            const facts = evaluated(this.test, right === null ? null : right.refinement, writes, this.site, reports);
            if (reports.stopped() || !this.alternate(writes, types, reports)) return false;
            this.result = logicalResult(types, writes, this.order.firstWhenTrue(), facts, right === null ? "Either" : right.outcome,
                this.first, this.second, this.site, reports);
            if (this.result === null) return false;
        } else if (this.order.coalescing() && !this.alternate(writes, types, reports)) return false;
        writes.enter(this.live);
        return writes.join(this.split, this.first, this.second, types, this.site, reports);
    }
}

export function absentEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types,
    test: NodeId, partition: Partition | null, writes: mut<Initialization>): Edges {
    return partition === null ? new Edges("Else", null) : edges(syntax, builder, owner, types, test, partition, true, writes);
}
