import type { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import { type List, rowAt, rowCount } from "../../platform/list.js";
import { Widen } from "../operations/build.js";
import { Not, Test as Presence } from "../operations/compute.js";
import { Choose } from "../operations/control.js";
import type { Target } from "../operations/call.js";
import type { OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { Borrow, Copy, Move, Write } from "../operations/transfer.js";
import { roleArgument } from "../storage/origin.js";
import type { Constant } from "../storage/constant.js";
import type { Place, PlaceId, Taken } from "../storage/place.js";
import { isTemporary, type Slot, type SlotId } from "../storage/slot.js";
import {
    type Call,
    Coalesce,
    Interpolate,
    Conditional,
    type ExpressionKind,
    Literal,
    Prefix,
    Read,
    Scalar,
    ShortCircuit,
} from "./expressions.js";
import { behind, filled, type Fillers, wholeSlot } from "./fillers.js";
import { partSlots } from "./inputs.js";
import { type Child, type OpenQuotation, OpenScalar, type Pause, type Site } from "./links.js";
import {
    Acquire,
    ProofOnly,
    BindingRef,
    Complete,
    Convert as ConvertPhase,
    ExpressionRef,
    Handoff,
    Invoke,
    Install,
    Observe,
    Request,
    type Occurrence,
    type Phase,
    type Point,
    StatementRef,
    sameNode,
    samePoint,
} from "./structure.js";
import { type Use, useRead, useTake, type Verified } from "./verified.js";

// Presence can be formed by negating a test of the absent alternatives.
// Both observations must belong to this coalescence.
export function observedPresence(
    code: Verified,
    makers: Fillers,
    parent: ExpressionRef,
    result: SlotId,
): Presence | null {
    const tree = code.body.structure();
    const row = rowAt(tree.expressions, parent.position);
    let slot = result;
    let before = rowCount(row.site.phases);
    for (let i: uint32 = 0; i < 2; i += 1) {
        if (!isTemporary(code.body.slot(slot)) || !code.body.slot(slot).content.owned()) {
            return null;
        }
        const id = makers.source(slot);
        if (id === null || !code.reached(id)) {
            return null;
        }
        const point = tree.link(id).point;
        if (
            !sameNode(point.node, parent) ||
            point.phase >= before ||
            !is<Observe>(rowAt(row.site.phases, point.phase))
        ) {
            return null;
        }
        const op = code.body.row(id).operation;
        if (is<Presence>(op)) {
            return op;
        }
        if (!is<Not>(op) || !is<Id<Place>>(op.operand)) {
            return null;
        }
        const observed = wholeSlot(code.body, op.operand);
        if (observed === null) {
            return null;
        }
        slot = observed;
        before = point.phase;
    }
    return null;
}

function matchesRead(code: Verified, read: Read, id: PlaceId): boolean {
    const tree = code.body.structure();
    const root = read.root;
    const actual = code.body.place(id).root;
    if (is<BindingRef>(root)) {
        return (
            root.owner.serial === tree.owner.serial &&
            root.position < rowCount(tree.bindings) &&
            is<Id<Slot>>(actual) &&
            rowAt(tree.bindings, root.position).slot.same(actual)
        );
    }
    return !is<Id<Slot>>(actual) && root.same(actual);
}

export class AccessProof {
    private readonly named: Point | null;
    private matched: boolean;
    private result: SlotId | null;

    constructor(named: Point | null) {
        this.named = named;
        this.matched = false;
        this.result = null;
    }

    accept(
        this: mut<AccessProof>,
        code: Verified,
        point: Point,
        operations: IdList<OperationRow>,
        phase: Phase,
    ): boolean {
        if (!is<Acquire | Observe>(phase)) {
            return true;
        }
        const acquire = is<Acquire>(phase);
        if (acquire && operations.count() !== 1) {
            return false;
        }
        for (let i: uint32 = 0; i < operations.count(); i += 1) {
            const op = code.body.row(operations.at(i)).operation;
            if (is<Copy>(op) && !acquire) {
                this.result = op.result;
                continue;
            }
            if (!acquire && !is<Borrow>(op)) {
                continue;
            }
            const prior = this.result;
            if (prior !== null) {
                if (acquire || !is<Borrow>(op)) {
                    return false;
                }
                const slot = wholeSlot(code.body, op.place);
                if (slot === null || !slot.same(prior) || !isTemporary(code.body.slot(slot))) {
                    return false;
                }
                this.result = op.result;
                continue;
            }
            const at = this.named;
            if (!acquire || this.matched || at === null || !sameNode(at.node, point.node) || at.phase !== point.phase) {
                return false;
            }
            if (is<Move>(op)) {
                this.result = op.result;
            } else if (is<Borrow>(op)) {
                this.result = op.result;
            } else if (is<Copy>(op)) {
                this.result = op.result;
            } else {
                return false;
            }
            this.matched = true;
        }
        return true;
    }

    complete(): boolean {
        return this.matched === (this.named !== null);
    }
}

// Fillers identifies a unique operation. At a join the supplier is instead
// the expression that installed every incoming value of the whole slot.
// The proof consumes inputs at Invoke. Validate their typed transfer
// first so that mapping to Invoke cannot silently repair a damaged take.
export function callHandoff(
    node: ExpressionRef,
    site: Site,
    call: Call<Child, Target>,
    children: List<Child>,
): boolean {
    const take = call.handoff;
    const invoke = call.invoke;
    if (
        !sameNode(take.node, node) ||
        !sameNode(invoke.node, node) ||
        take.phase >= invoke.phase ||
        invoke.phase >= rowCount(site.phases) ||
        !is<Handoff>(rowAt(site.phases, take.phase)) ||
        !is<Invoke>(rowAt(site.phases, invoke.phase))
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(children); i += 1) {
        const point = rowAt(children, i).take;
        if (!sameNode(point.node, node) || point.phase !== take.phase) {
            return false;
        }
    }
    return true;
}

// A statement that keeps the boolean across a scope accepts it at
// the unique write to that temporary. The later choice just reads it.
export function testHandoff(
    code: Verified,
    makers: Fillers,
    parent: StatementRef,
    edge: Child,
    operations: IdList<OperationRow>,
): boolean {
    const test = edge.decision;
    if (test === null) {
        return false;
    }
    const direct = sameNode(test.node, edge.take.node) && test.phase === edge.take.phase;
    for (let i: uint32 = 0; i < operations.count(); i += 1) {
        const id = operations.at(i);
        const op = code.body.row(id).operation;
        if (!is<Choose>(op) || !code.reached(id)) {
            continue;
        }
        const value = op.test;
        const slot = is<Id<Place>>(value) ? wholeSlot(code.body, value) : null;
        if (slot === null || !isTemporary(code.body.slot(slot)) || !code.body.slot(slot).content.owned()) {
            return direct;
        }
        const source = makers.source(slot);
        if (source === null || !code.reached(source)) {
            return direct;
        }
        const tree = code.body.structure();
        const point = tree.link(source).point;
        const operation = code.body.row(source).operation;
        // A cursor tests the absence flag after its request has stored the whole result.
        if (is<Presence>(operation) && sameNode(point.node, parent) && sameNode(edge.take.node, parent)) {
            const row = rowAt(tree.statements, parent.position);
            if (is<Request>(rowAt(row.site.phases, edge.take.phase))) {
                const place = operation.place;
                const slot = wholeSlot(code.body, place) ?? behind(code.body, place);
                if (slot === null || code.body.place(place).steps.count > 1) {
                    return false;
                }
                const write = makers.source(slot);
                if (write === null || !code.reached(write) || !is<Write>(code.body.row(write).operation)) {
                    return false;
                }
                const request = tree.link(write).point;
                return sameNode(request.node, parent) && request.phase === edge.take.phase;
            }
        }
        if (!sameNode(point.node, parent) || !is<Write>(operation)) {
            return direct;
        }
        const row = rowAt(tree.statements, parent.position);
        return (
            sameNode(edge.take.node, parent) &&
            point.phase === edge.take.phase &&
            is<Install>(rowAt(row.site.phases, point.phase))
        );
    }
    return true;
}

export class OperandSources {
    readonly makers: borrow<Fillers, makers>;
    private readonly joined: Uint32Vector;

    constructor(code: Verified, makers: Fillers) {
        this.makers = makers;
        const tree = code.body.structure();
        let joined = zeros(code.body.slotCount());
        const conflict: uint32 = 0xffff_ffff;
        for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
            const id = new Id<OperationRow>(i);
            if (!code.reached(id)) {
                continue;
            }
            const instruction = code.body.row(id);
            const op = instruction.operation;
            if (is<Parts>(op)) {
                const slots = partSlots(code.body, op);
                for (let j: uint32 = 0; j < slots.count(); j += 1) {
                    joined.replace(slots.at(j).position, conflict);
                }
                continue;
            }
            if (is<Borrow>(op) && op.access.mutable()) {
                const lent = wholeSlot(code.body, op.place);
                if (lent !== null) {
                    joined.replace(lent.position, conflict);
                }
            }
            const slot = filled(code.body, instruction.operation);
            if (slot === null || makers.source(slot) !== null) {
                continue;
            }
            const at = tree.link(id).point;
            const node = at.node;
            const previous = joined.at(slot.position);
            if (is<Write>(op) && is<ExpressionRef>(node) && (previous === 0 || previous === node.position + 1)) {
                const row = rowAt(tree.expressions, node.position);
                if (is<Install>(rowAt(row.site.phases, at.phase))) {
                    joined.replace(slot.position, node.position + 1);
                    continue;
                }
            }
            joined.replace(slot.position, conflict);
        }
        this.joined = move(joined);
    }

    // The question asked by ?? belongs to the coalescence, while its
    // left input owns both the loan and the decision that consumes it.
    private presence(
        code: Verified,
        edge: Child,
        parent: Occurrence | null,
        read: Read,
        subject: PlaceId,
    ): boolean | null {
        const test = edge.decision;
        if (test === null || !is<ExpressionRef>(parent)) {
            return null;
        }
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, parent.position);
        if (!is<Coalesce<Child>>(row.kind) || !sameNode(row.kind.left.expression, edge.expression)) {
            return null;
        }
        const result = wholeSlot(code.body, subject);
        if (
            result === null ||
            !isTemporary(code.body.slot(result)) ||
            !code.body.slot(result).content.owned() ||
            !sameNode(test.node, edge.take.node) ||
            test.phase !== edge.take.phase
        ) {
            return false;
        }
        const observation = observedPresence(code, this.makers, parent, result);
        if (observation === null) {
            return false;
        }
        const observed = observation.place;
        const direct = wholeSlot(code.body, observed);
        const slot = direct ?? behind(code.body, observed);
        if (slot === null || !isTemporary(code.body.slot(slot))) {
            return false;
        }
        const source = this.makers.source(slot);
        if (source === null || !code.reached(source)) {
            return false;
        }
        const held = code.body.row(source).operation;
        const start = tree.link(source).point;
        const input = rowAt(tree.expressions, edge.expression.position);
        if (
            !sameNode(start.node, edge.expression) ||
            start.phase >= test.phase ||
            !is<Acquire>(rowAt(input.site.phases, start.phase))
        ) {
            return false;
        }
        if (direct !== null) {
            if (!edge.mode.owned()) {
                return false;
            }
            if (is<Move>(held)) {
                return matchesRead(code, read, held.place);
            }
            return is<Copy>(held) && matchesRead(code, read, held.place);
        }
        if (!is<Borrow>(held) || code.body.place(observed).steps.count !== 1) {
            return false;
        }
        const moduleRead = !is<BindingRef>(read.root) && edge.mode.owned() && held.access.read();
        return (held.access.same(edge.mode) || moduleRead) && matchesRead(code, read, held.place);
    }

    // An open scalar update reads its old destination once. Its left
    // child names the temporary filled at that observation.
    private savedRead(code: Verified, edge: Child, read: Read, use: Use): boolean | null {
        const id = use.site;
        const owner = edge.take.node;
        if (!is<Id<OperationRow>>(id) || !is<ExpressionRef>(owner)) {
            return null;
        }
        const op = code.body.row(id).operation;
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, owner.position);
        if (!is<Copy>(op) || !is<Scalar<Child> | OpenScalar>(row.kind)) {
            return null;
        }
        const root = read.root;
        const point = tree.link(id).point;
        const left: borrow<Child> = is<OpenScalar>(row.kind) ? row.kind.left : row.kind.left;
        if (
            !is<BindingRef>(root) ||
            root.owner.serial !== tree.owner.serial ||
            root.position >= rowCount(tree.bindings) ||
            !sameNode(left.expression, edge.expression) ||
            !sameNode(point.node, owner) ||
            point.phase !== edge.take.phase ||
            !is<Observe>(rowAt(row.site.phases, point.phase))
        ) {
            return false;
        }
        const result = rowAt(tree.bindings, root.position).slot;
        const source = this.makers.source(result);
        return (
            isTemporary(code.body.slot(result)) &&
            source !== null &&
            source.same(id) &&
            op.result.same(result) &&
            use.action.same(useRead) &&
            is<Id<Place>>(use.subject) &&
            op.place.same(use.subject)
        );
    }

    // The prefix chain was bounded and checked on entry to supplies.
    // Consume each installation at most once, from outer to inner.
    private installed(code: Verified, first: ExpressionRef, last: ExpressionRef, point: Point): ExpressionRef | null {
        const tree = code.body.structure();
        let cursor = first;
        while (!sameNode(cursor, last)) {
            const prefix = rowAt(tree.expressions, cursor.position);
            if (!is<Prefix<Child>>(prefix.kind)) {
                return null;
            }
            const result = prefix.kind.result;
            if (sameNode(point.node, cursor)) {
                return point.phase < result.take.phase && is<Install>(rowAt(prefix.site.phases, point.phase))
                    ? result.expression
                    : null;
            }
            cursor = result.expression;
        }
        return null;
    }

    // An operand can name a temporary instead of the expression's original
    // place. Follow the consuming parent's conversions only to this exact child.
    private supplies(code: Verified, edge: Child, slot: SlotId, loan: boolean): boolean {
        const tree = code.body.structure();
        const owner = edge.take.node;
        if (loan) {
            if (!is<ExpressionRef>(owner)) {
                return false;
            }
            const parent = rowAt(tree.expressions, owner.position);
            const phase = rowAt(parent.site.phases, edge.take.phase);
            if (!is<Handoff>(phase)) {
                // Primitive witnesses keep the exact loan setup of the call.
                // Its empty handoff now precedes the scalar or string operation.
                const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = parent.kind;
                if (!is<Complete>(phase) || !is<Scalar<Child> | Interpolate<Child>>(kind)) {
                    return false;
                }
            }
        }
        // A prefix forwards only its result. Conversions in the caller
        // still belong to the original handoff, outside all prefixes.
        let expression = edge.expression;
        let remaining = rowCount(tree.expressions);
        while (true) {
            const current = rowAt(tree.expressions, expression.position);
            if (!is<Prefix<Child>>(current.kind)) {
                break;
            }
            const result = current.kind.result;
            if (
                remaining === 0 ||
                !sameNode(result.take.node, expression) ||
                result.take.phase >= rowCount(current.site.phases) ||
                !is<Complete>(rowAt(current.site.phases, result.take.phase)) ||
                result.expression.owner.serial !== tree.owner.serial ||
                result.expression.position >= rowCount(tree.expressions)
            ) {
                return false;
            }
            remaining -= 1;
            expression = result.expression;
        }
        const row = rowAt(tree.expressions, expression.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        let before = edge.take.phase;
        let prefix = edge.expression;
        let at: Taken = slot;
        while (is<Id<Slot>>(at)) {
            if (!isTemporary(code.body.slot(at))) {
                return false;
            }
            const source = this.makers.source(at);
            if (source === null) {
                return (
                    code.body.slot(at).content.owned() &&
                    this.joined.at(at.position) === expression.position + 1 &&
                    is<Conditional<Child> | ShortCircuit<Child> | Coalesce<Child>>(kind)
                );
            }
            const point = tree.link(source).point;
            if (!code.reached(source) || (sameNode(point.node, owner) && point.phase >= before)) {
                return false;
            }
            const op = code.body.row(source).operation;
            if (sameNode(point.node, expression)) {
                if (!code.body.slot(at).content.owned()) {
                    return false;
                }
                if (is<Read>(kind)) {
                    if (is<Move>(op)) {
                        return matchesRead(code, kind, op.place);
                    }
                    return is<Copy>(op) && matchesRead(code, kind, op.place);
                }
                return (
                    !is<Literal>(kind) || (is<Write>(op) && is<Id<Constant>>(op.value) && kind.constant.same(op.value))
                );
            }
            if (is<Write>(op) && !sameNode(prefix, expression)) {
                const next = this.installed(code, prefix, expression, point);
                if (next !== null) {
                    const target = wholeSlot(code.body, op.place);
                    if (target === null || !at.same(target) || !code.body.slot(at).content.owned()) {
                        return false;
                    }
                    prefix = next;
                    at = op.value;
                    continue;
                }
            }
            if (!loan || !is<ExpressionRef>(owner) || !sameNode(point.node, owner)) {
                return false;
            }
            const phase = rowAt(rowAt(tree.expressions, owner.position).site.phases, point.phase);
            if (is<Borrow>(op) && is<ProofOnly>(phase) && before === edge.take.phase && op.access.read()) {
                const value = wholeSlot(code.body, op.place);
                if (value === null || !code.body.slot(value).content.owned()) {
                    return false;
                }
                at = value;
            } else if (is<Write>(op) && is<Install>(phase) && is<Id<Constant>>(op.value)) {
                at = op.value;
            } else if (is<Widen>(op) && is<ConvertPhase>(phase) && before < edge.take.phase) {
                at = op.value;
            } else {
                return false;
            }
            before = point.phase;
        }
        return is<Literal>(kind) && is<Id<Constant>>(at) && kind.constant.same(at);
    }

    // The return uses its local save. Follow a loan to the slot that supplied it.
    private prepared(code: Verified, edge: Child, use: Use): boolean {
        const expected = edge.convert;
        const subject = use.subject;
        let slot: SlotId | null = is<Id<Slot>>(subject)
            ? subject
            : is<Id<Place>>(subject)
              ? wholeSlot(code.body, subject)
              : null;
        let before = edge.take.phase;
        while (slot !== null) {
            const source = this.makers.source(slot);
            if (source === null || !code.reached(source)) {
                break;
            }
            const point = code.body.structure().link(source).point;
            if (!sameNode(point.node, edge.take.node) || point.phase >= before) {
                break;
            }
            before = point.phase;
            const row = code.body.row(source);
            const work = row.operation;
            if (is<Borrow>(work)) {
                slot = wholeSlot(code.body, work.place);
                continue;
            }
            if (is<Write>(work)) {
                if (!isTemporary(code.body.slot(slot)) || row.origin.role.same(roleArgument)) {
                    break;
                }
                if (expected === null && sameNode(point.node, edge.expression)) {
                    const expression = rowAt(code.body.structure().expressions, edge.expression.position);
                    if (!is<Install>(rowAt(expression.site.phases, point.phase))) {
                        return false;
                    }
                    if (is<Literal>(expression.kind)) {
                        // A folded test can install its literal before the decision.
                        const install = expression.kind.install;
                        return install !== null && samePoint(install, point) && this.supplies(code, edge, slot, false);
                    }
                    if (is<Prefix<Child>>(expression.kind)) {
                        return this.supplies(code, edge, slot, false);
                    }
                }
            } else if (!is<Widen>(work)) {
                break;
            }
            return expected !== null && samePoint(point, expected);
        }
        return expected === null;
    }

    accepts(code: Verified, edge: Child, parent: Occurrence | null, use: Use): boolean {
        if (!this.prepared(code, edge, use)) {
            return false;
        }
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, edge.expression.position);
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
        const subject = use.subject;
        if (is<Id<Constant>>(subject)) {
            const test = edge.decision;
            if (
                test !== null &&
                is<ExpressionRef>(parent) &&
                sameNode(test.node, edge.expression) &&
                sameNode(test.node, edge.take.node) &&
                test.phase === edge.take.phase
            ) {
                const outer = rowAt(tree.expressions, parent.position);
                if (is<Coalesce<Child>>(outer.kind) && sameNode(outer.kind.left.expression, edge.expression)) {
                    // Assembly checks the constant boolean against the left literal's presence.
                    return true;
                }
            }
            return !is<Literal>(kind) || kind.constant.same(subject);
        }
        if (is<Id<Place>>(subject)) {
            if (!is<Read>(kind)) {
                return true;
            }
            const coalesced = this.presence(code, edge, parent, kind, subject);
            if (coalesced !== null) {
                return coalesced;
            }
            const retained = this.savedRead(code, edge, kind, use);
            if (retained !== null) {
                return retained;
            }
            if (matchesRead(code, kind, subject)) {
                return true;
            }
            const slot = wholeSlot(code.body, subject);
            const acquire = kind.acquire;
            if (acquire !== null && use.action.same(useRead) && edge.mode.read()) {
                const loan = slot ?? behind(code.body, subject);
                if (loan !== null && code.body.place(subject).steps.count <= 1 && isTemporary(code.body.slot(loan))) {
                    const source = this.makers.source(loan);
                    if (source !== null && code.reached(source) && samePoint(tree.link(source).point, acquire)) {
                        const op = code.body.row(source).operation;
                        if (is<Borrow>(op)) {
                            return (
                                op.result.same(loan) && op.access.same(edge.mode) && matchesRead(code, kind, op.place)
                            );
                        }
                    }
                }
            }
            if (
                slot === null &&
                edge.mode.owned() &&
                use.action.same(useRead) &&
                use.access.read() &&
                code.body.place(subject).steps.count === 1
            ) {
                const loan = behind(code.body, subject);
                return loan !== null && this.supplies(code, edge, loan, true);
            }
            if (slot === null) {
                return false;
            }
            return this.supplies(code, edge, slot, false);
        }
        // A stored decision takes the observed slot before the choice
        // reads its destination. Equal modes say nothing about its source.
        if (edge.decision !== null && is<StatementRef>(parent) && is<Read>(kind) && is<Id<Slot>>(subject)) {
            return use.action.same(useTake) && edge.mode.same(use.access) && this.supplies(code, edge, subject, false);
        }
        if (!use.action.same(useTake) || edge.mode.same(use.access)) {
            return true;
        }
        return (
            edge.mode.owned() && use.access.read() && is<Id<Slot>>(subject) && this.supplies(code, edge, subject, true)
        );
    }
}
