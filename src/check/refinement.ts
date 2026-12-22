import { legacyArgument, legacyKind, legacyUngroup, type SyntaxForm, formCoalesce, formConditional,
    formLogicalAnd, formLogicalNot, formLogicalOr } from "../syntax/legacy.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { kindBoolean, kindNever, kindUnion } from "../model/type-kinds.js";
import { actAbsence, actEqual, actFalse, actFieldPlace, actNotEqual, actPayloadPlace, actTrue, actTypeTest } from "./action-kinds.js";
import { type BranchOutcome, thenOnly, elseOnly, eitherArm, branchOutcome } from "./control.js";
import type { Headers } from "../signatures/headers.js";
import { partitionAbsence } from "../types/patterns.js";
import { type NodeId } from "../syntax/node.js";
import { type TypeId } from "../base/ids.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Span } from "../source/span.js";
import { PairIndex } from "../base/pair-index.js";
import { move, Error, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Syntax } from "../syntax/tree.js";
import { type Partition } from "../types/type-rows.js";
import type { Types } from "../types/formation.js";
import type { BodyBuilder } from "./contexts.js";
import type { Initialization } from "./initialization.js";
import type { Split } from "./flow-facts.js";
import type { LocalFlow } from "./locals.js";
import { Branch, Refinement, Refinements } from "./flow-actions.js";

export function installedType(syntax: Syntax, builder: BodyBuilder, assignment: NodeId): TypeId {
    const source = syntax.child(assignment, syntax.childCount(assignment) - 1);
    const actual = builder.action(source);
    if (actual === null) throw new Error("Missing installation source");
    const supply = builder.output.instances.interfaces.supply(source);
    return supply === null ? actual.type : supply.destination;
}

// Run on the normal edge, after the old occupant's release decision.
export function assignedCase(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types, assignment: NodeId,
    writes: mut<Initialization>, reports: mut<Reports>): boolean {
    const target = builder.decision(legacyUngroup(syntax, syntax.child(assignment, 0)));
    if (!types.kind(target.type).same(kindUnion)) return true;
    if (target.kind.same(actPayloadPlace) || (target.kind.same(actFieldPlace) && !builder.output.ops.field.get(target).installation.value())) return true;
    const actual = installedType(syntax, builder, assignment);
    if (actual.position === target.type.position || types.kind(actual).same(kindNever)) return true;
    const place = writes.locate(builder.output.ops, syntax, owner, target);
    if (place === null || place.uncertain !== null || place.storage.position !== target.type.position) return true;
    const site = syntax.span(assignment);
    if (!reports.admitWork(chargeFlow, 1, site)) return false;
    writes.refine(place, actual, site, site);
    return true;
}

function edges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types,
    subject: NodeId, partition: Partition, positive: boolean, writes: mut<Initialization>): Branch {
    const whenTrue = positive ? partition.matched : partition.remaining;
    const whenFalse = positive ? partition.remaining : partition.matched;
    const outcome = types.kind(whenTrue).same(kindNever) ? elseOnly : types.kind(whenFalse).same(kindNever) ? thenOnly : eitherArm;
    const place = writes.locate(builder.output.ops, syntax, owner, builder.action(legacyUngroup(syntax, subject)));
    if (place === null || place.uncertain !== null) return new Branch(outcome, null);
    const proof = syntax.span(subject);
    return new Branch(outcome, new Refinements(new Refinement(place, whenTrue, whenFalse, proof, proof)));
}

function partitionEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: mut<Types>, test: NodeId,
    composed: owned<Branch | null>, writes: mut<Initialization>, reports: mut<Reports>): Branch | null {
    let node = legacyUngroup(syntax, test);
    let positive = true;
    while (legacyKind(syntax, node).same(formLogicalNot)) {
        positive = !positive;
        node = legacyUngroup(syntax, syntax.child(node, 0));
    }
    const action = builder.action(node);
    if (composed !== null) {
        if (positive) return move(composed);
        let reversed: Refinements | null = null;
        const facts: borrow<Refinements | null> = composed.refinement;
        for (let i: uint32 = 0; facts !== null && i < facts.count(); i += 1) {
            const fact = facts.at(i);
            if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return null;
            const opposite = new Refinement(fact.place, fact.whenFalse, fact.whenTrue, fact.falseProof, fact.trueProof);
            if (reversed === null) reversed = new Refinements(move(opposite));
            else reversed.prepend(move(opposite));
        }
        const truth = composed.outcome;
        return new Branch(branchOutcome(truth.second, truth.first), move(reversed));
    }
    if (action !== null && (action.kind.same(actTrue) || action.kind.same(actFalse))) {
        return new Branch((action.kind.same(actTrue)) === positive ? thenOnly : elseOnly, null);
    }
    if (action !== null && action.kind.same(actTypeTest)) {
        return edges(syntax, builder, owner, types, legacyArgument(syntax, node, 0), builder.output.ops.test.get(action).partition, positive, writes);
    }
    if (action === null || (!action.kind.same(actEqual) && !action.kind.same(actNotEqual))) return null;
    const first = legacyUngroup(syntax, syntax.child(node, 0));
    const second = legacyUngroup(syntax, syntax.child(node, 1));
    const left = builder.action(first);
    const right = builder.action(second);
    const testLeft = left !== null && left.kind.same(actAbsence);
    if (!testLeft && (right === null || !right.kind.same(actAbsence))) return null;
    if (left === null || right === null) throw new Error("Missing tested operand");
    const subject = testLeft ? second : first;
    const cases = partitionAbsence(types, testLeft ? right.type : left.type, reports, syntax.span(node));
    if (cases === null) return null;
    return edges(syntax, builder, owner, types, subject, cases, (action.kind.same(actEqual)) === positive, writes);
}

export function testEdges(syntax: Syntax, builder: mut<BodyBuilder>, owner: NodeId, headers: mut<Headers>, test: NodeId,
    composed: owned<Branch | null>, locals: mut<LocalFlow>, reports: mut<Reports>): Branch | null {
    const action = builder.action(test);
    if (action === null || !headers.types().kind(action.type).same(kindBoolean)) return null;
    const result = partitionEdges(syntax, builder, owner, headers.editTypes(), test, move(composed), locals.writes, reports);
    if (result !== null || reports.stopped() || !locals.writes.live()) return move(result);
    const truth = locals.constants().truth(syntax, builder, headers, test, reports);
    if (truth === null) return null;
    return new Branch(truth, null);
}

export function applyEdge(writes: mut<Initialization>, types: Types, refinement: Refinements | null, first: boolean,
    site: Span, reports: mut<Reports>): boolean {
    for (let i: uint32 = 0; refinement !== null && i < refinement.count(); i += 1) {
        const fact = refinement.at(i);
        if (!reports.admitWork(chargeFlow, 1, site)) return false;
        const type = first ? fact.whenTrue : fact.whenFalse;
        if (!types.kind(type).same(kindNever)) writes.refine(fact.place, type, first ? fact.trueProof : fact.falseProof, site);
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

export function armOrder(kind: SyntaxForm): ArmOrder | null {
    if (kind.same(formConditional)) return conditional;
    if (kind.same(formCoalesce)) return coalescing;
    if (kind.same(formLogicalAnd)) return conjunction;
    if (kind.same(formLogicalOr)) return disjunction;
    return null;
}

function evaluatedLeft(left: Refinements | null, right: Refinements | null, writes: Initialization, site: Span,
    reports: mut<Reports>): Refinements | null {
    if (left === null) return null;
    let known: PairIndex | null = null;
    for (let i: uint32 = 0; right !== null && i < right.count(); i += 1) {
        const fact = right.at(i);
        if (known === null) known = new PairIndex();
        if (!reports.admitWork(chargeFlow, 1, site)) return null;
        known.insert(fact.place.id.index(), 0, 0);
    }
    let result: Refinements | null = null;
    for (let i: uint32 = 0; i < left.count(); i += 1) {
        const fact = left.at(i);
        if (!reports.admitWork(chargeFlow, 1, site)) return null;
        if (known !== null && known.lookup(fact.place.id.index(), 0) !== null) continue;
        const current = writes.view(fact.place);
        const addition = new Refinement(fact.place, current, current, fact.trueProof, fact.falseProof);
        if (result === null) result = new Refinements(move(addition));
        else result.prepend(move(addition));
    }
    return move(result);
}

function logicalResult(types: mut<Types>, writes: Initialization, and: boolean, additions: Refinements | null,
    rightFacts: Refinements | null, right: BranchOutcome, runs: boolean, skips: boolean, site: Span,
    reports: mut<Reports>): Branch | null {
    const direct = runs && right.allows(and);
    const indirect = runs && right.allows(!and);
    let combined: Refinements | null = null;
    for (let group: uint32 = 0; group < 2; group += 1) {
        const facts: borrow<Refinements | null> = group === 0 ? additions : rightFacts;
        if (facts === null) continue;
        for (let i: uint32 = 0; i < facts.count(); i += 1) {
            const fact = facts.at(i);
            if (!reports.admitWork(chargeFlow, 1, site)) return null;
            const conditional = and ? fact.whenTrue : fact.whenFalse;
            const negative = and ? fact.whenFalse : fact.whenTrue;
            const skipped = writes.view(fact.place);
            const other = skips && indirect ? types.joinCases(fact.place.storage, negative, skipped, reports, site)
                : indirect ? negative : skipped;
            if (other === null) return null;
            const yes = direct ? conditional : types.primitive(kindNever);
            const no = skips || indirect ? other : types.primitive(kindNever);
            const joined = new Refinement(fact.place, and ? yes : no, and ? no : yes,
                and ? fact.trueProof : null, and ? null : fact.falseProof);
            if (combined === null) combined = new Refinements(move(joined));
            else combined.prepend(move(joined));
        }
    }
    const positive = and ? direct : skips || indirect;
    const negative = and ? skips || indirect : direct;
    return new Branch(branchOutcome(positive, negative), move(combined));
}

export class ExpressionChoice {
    private readonly live: boolean;
    private split: Split;
    private readonly runs: boolean;
    private readonly decision: Branch | null;
    private readonly site: Span;
    readonly order: ArmOrder;
    private first: boolean;
    private second: boolean;
    private inSecond: boolean;

    constructor(order: ArmOrder, node: NodeId, site: Span, decision: owned<Branch | null>, writes: mut<Initialization>,
        types: Types, reports: mut<Reports>) {
        this.inSecond = false;
        this.order = order;
        this.site = site;
        this.live = writes.live();
        this.split = writes.journal.split(node);
        const taken = order.firstWhenTrue();
        const outcome = decision === null ? eitherArm : decision.outcome;
        this.first = outcome.allows(taken);
        this.runs = this.first;
        this.second = outcome.allows(!taken);
        this.decision = move(decision);
        writes.enter(this.live && this.first);
        applyEdge(writes, types, this.decision === null ? null : this.decision.refinement, taken, site, reports);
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
        return branchOutcome(left, right);
    }

    alternate(this: mut<ExpressionChoice>, writes: mut<Initialization>, types: Types, reports: mut<Reports>): boolean {
        if (!writes.journal.alternate(this.split, this.first, this.site, reports)) return false;
        this.inSecond = true;
        writes.enter(this.live && this.second);
        if (!this.runs && this.order.logical()) return true;
        return applyEdge(writes, types, this.decision === null ? null : this.decision.refinement, !this.order.firstWhenTrue(), this.site, reports);
    }

    compose(this: mut<ExpressionChoice>, syntax: Syntax, builder: mut<BodyBuilder>, owner: NodeId, locals: mut<LocalFlow>,
        headers: mut<Headers>, node: NodeId, composed: owned<Branch | null>, reports: mut<Reports>): Branch | null {
        if (!this.order.logical()) throw new Error("Expected a logical choice");
        const right = testEdges(syntax, builder, owner, headers, syntax.child(node, 1), move(composed), locals, reports);
        if (reports.stopped()) return null;
        const additions = evaluatedLeft(this.decision === null ? null : this.decision.refinement, right === null ? null : right.refinement, locals.writes, this.site, reports);
        if (reports.stopped() || !this.alternate(locals.writes, headers.types(), reports)) return null;
        return logicalResult(headers.editTypes(), locals.writes, this.order.firstWhenTrue(), additions,
            right === null ? null : right.refinement, right === null ? eitherArm : right.outcome,
            this.first, this.second, this.site, reports);
    }

    abandon(writes: mut<Initialization>, reports: mut<Reports>): void {
        if (!writes.journal.rewind(this.split.mark, this.site, reports)) return;
        writes.journal.restoreBoundary(this.split);
        writes.enter(this.live);
    }

    finish(this: mut<ExpressionChoice>, locals: mut<LocalFlow>, headers: mut<Headers>, reports: mut<Reports>): boolean {
        if (this.order.coalescing() && !this.alternate(locals.writes, headers.types(), reports)) return false;
        locals.writes.enter(this.live);
        return locals.writes.journal.join(this.split, this.first, this.second, headers.editTypes(), this.site, reports);
    }
}

export function absentEdges(syntax: Syntax, builder: BodyBuilder, owner: NodeId, types: Types,
    test: NodeId, partition: Partition | null, writes: mut<Initialization>): Branch {
    return partition === null ? new Branch(elseOnly, null) : edges(syntax, builder, owner, types, test, partition, true, writes);
}
