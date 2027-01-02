import { Id } from "../../base/identity/id.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../platform/core.js";
import { editRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { ListAction, MachineTarget, listAppend, listAppendOwned, listPush } from "../operations/machine.js";
import { ArrayBuild, Complete, Join } from "../operations/build.js";
import { Call, type Target, ValueTarget } from "../operations/call.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import { Copy, Write } from "../operations/transfer.js";
import { ElementStep, type Place, type PlaceId } from "../storage/place.js";
import { isTemporary, type Slot } from "../storage/slot.js";
import type { Body } from "./body.js";
import { type Use, type Verified, useEnd, usePut } from "./verified.js";
import { IdList } from "../../base/identity/list.js";
import { sameOpenForm } from "../../types/builtins/open-numbers.js";
import { Arithmetic, Bound, OpenCompute } from "../operations/compute.js";
import type { Constant } from "../storage/constant.js";
import { OperandSources } from "./operands.js";
import { Fillers, wholeSlot } from "./fillers.js";
import { AppendRange, Construct, type ExpressionKind, Initializer, Scalar } from "./expressions.js";
import { type Child, type OpenQuotation, OpenScalar, type Pause, type Site } from "./links.js";
import {
    Install,
    ExpressionRef,
    Observe,
    type Occurrence,
    Point,
    SelectPlace,
    StatementRef,
    sameNode,
} from "./structure.js";
import { PatternCheck, Update, type StatementKind } from "./statements.js";

export class InputUse {
    parent: Occurrence | null;
    edge: Child | null;
    readonly observation: Point;
    uses: IdList<Use>;
    place: PlaceId | null;
    joined: boolean;

    constructor(node: ExpressionRef, site: Site) {
        this.parent = null;
        this.edge = null;
        this.uses = new IdList<Use>();
        this.place = null;
        this.joined = false;
        let chosen: uint32 = 0;
        for (let j: uint32 = 0; j < rowCount(site.phases); j += 1) {
            const phase = rowAt(site.phases, j);
            if (is<Observe>(phase)) {
                chosen = j;
                break;
            }
            if (is<SelectPlace>(phase)) {
                chosen = j;
            }
        }
        this.observation = new Point(node, chosen);
    }

    location(this: mut<InputUse>, place: PlaceId): void {
        if (this.joined) {
            return;
        }
        if (this.place !== null && !this.place.same(place)) {
            this.joined = true;
            this.place = null;
        } else {
            this.place = place;
        }
    }
}

// Selector reads precede their place in verified order and belong to that
// address. They are not additional arguments to the parent operation.
function selectors(body: Body, id: PlaceId): uint32 {
    const steps = body.place(id).steps;
    let n: uint32 = 0;
    for (let i: uint32 = 0; i < steps.count; i += 1) {
        if (is<ElementStep>(body.step(body.at(steps, i)))) {
            n += 1;
        }
    }
    return n;
}

function operandIds(code: Verified, id: OperationId): IdList<Use> {
    let ids = new IdList<Use>();
    const op = code.body.row(id).operation;
    const run = code.uses(id);
    const first: uint32 = is<Write>(op) ? selectors(code.body, op.place) : 0;
    for (let i = first; i < run.count; i += 1) {
        const key = code.at(run, i);
        const use = code.use(key);
        if (use.action.same(usePut) || use.action.same(useEnd)) {
            continue;
        }
        const subject = use.subject;
        if (is<Id<Place>>(subject)) {
            const count = selectors(code.body, subject);
            if (count > ids.count()) {
                throw new Error("Missing verified address input");
            }
            const remaining = ids.count() - count;
            ids.truncate(remaining);
        }
        ids.append(key);
    }
    if (is<Bound>(op) && ids.count() === 2) {
        const tree = code.body.structure();
        const owner = tree.link(id).point.node;
        if (is<StatementRef>(owner) && is<PatternCheck<Child>>(rowAt(tree.statements, owner.position).kind)) {
            onlyFinal(ids);
        } else if (is<ExpressionRef>(owner)) {
            ids.truncate(1);
        }
    }
    return move(ids);
}

// One operand was consumed earlier. Only its unique saved copy can
// account for the extra proof input at the computation.
function savedLeft(code: Verified, makers: Fillers, at: Point, op: Arithmetic | OpenCompute): boolean {
    const tree = code.body.structure();
    const owner = at.node;
    const operand = is<Arithmetic>(op) ? op.left : op.left;
    if (!is<Id<Place>>(operand)) {
        return false;
    }
    const slot = wholeSlot(code.body, operand);
    const source = slot === null ? null : makers.source(slot);
    if (source === null || !code.reached(source) || !is<Copy>(code.body.row(source).operation)) {
        return false;
    }
    const point = tree.link(source).point;
    if (!sameNode(point.node, owner) || point.phase >= at.phase) {
        return false;
    }
    if (is<StatementRef>(owner)) {
        const row = rowAt(tree.statements, owner.position);
        const kind: borrow<StatementKind<Child, Pause, Point>> = row.kind;
        return (
            is<Arithmetic>(op) &&
            is<Update<Child>>(kind) &&
            kind.compute.phase === at.phase &&
            sameNode(kind.old.node, owner) &&
            point.phase === kind.old.phase &&
            kind.operation.operator.same(op.operator) &&
            kind.operation.domain.same(op.domain) &&
            kind.operation.policy.same(op.policy)
        );
    }
    const row = rowAt(tree.expressions, owner.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (!is<Scalar<Child> | OpenScalar>(kind)) {
        return false;
    }
    const left: borrow<Child> = is<OpenScalar>(kind) ? kind.left : kind.left;
    const right: borrow<Child | null> = is<OpenScalar>(kind) ? kind.right : kind.right;
    if (
        right === null ||
        !sameNode(right.take.node, owner) ||
        right.take.phase !== at.phase ||
        !sameNode(left.take.node, owner) ||
        left.take.phase !== point.phase ||
        !is<Observe>(rowAt(row.site.phases, point.phase))
    ) {
        return false;
    }
    if (is<OpenScalar>(kind)) {
        return (
            is<OpenCompute>(op) &&
            op.right !== null &&
            kind.operation.type.same(op.operation.type) &&
            sameOpenForm(kind.operation.form, op.operation.form)
        );
    }
    return (
        is<Arithmetic>(op) &&
        kind.operation.operator.same(op.operator) &&
        kind.operation.domain.same(op.domain) &&
        kind.operation.policy.same(op.policy)
    );
}

function installation(code: Verified, makers: Fillers, at: Point, call: Call, child: Child): boolean {
    const tree = code.body.structure();
    const id = at.node;
    const target = call.target;
    if (
        !is<ExpressionRef>(id) ||
        !is<MachineTarget>(target) ||
        !is<ListAction>(target.operation) ||
        call.result !== null
    ) {
        return false;
    }
    const row = rowAt(tree.expressions, id.position);
    const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = row.kind;
    if (
        !is<Construct<Child>>(kind) ||
        kind.receiver.position >= rowCount(tree.bindings) ||
        call.inputs.count < 2 ||
        !is<Install>(rowAt(row.site.phases, at.phase))
    ) {
        return false;
    }
    const loan = code.body.taken(code.body.at(call.inputs, 0));
    if (!is<Id<Slot>>(loan)) {
        return false;
    }
    const grant = makers.loan(loan);
    if (grant === null || !grant.access.mutable()) {
        return false;
    }
    const root = wholeSlot(code.body, grant.place);
    if (root === null || !root.same(rowAt(tree.bindings, kind.receiver.position).slot)) {
        return false;
    }
    const action = target.operation.action;
    for (let i: uint32 = 0; i < rowCount(kind.parts); i += 1) {
        const part = rowAt(kind.parts, i);
        if (is<Initializer<Child>>(part) && part.install.phase === at.phase) {
            return (
                listPush.same(action) &&
                call.inputs.count === 2 &&
                part.value.expression.position === child.expression.position
            );
        }
        if (is<AppendRange<Child>>(part) && part.install.phase === at.phase) {
            return (
                (listAppend.same(action) || listAppendOwned.same(action)) &&
                call.inputs.count === 3 &&
                part.source.expression.position === child.expression.position &&
                is<Id<Constant>>(code.body.taken(code.body.at(call.inputs, 1)))
            );
        }
    }
    return false;
}

function onlyFinal(ids: mut<IdList<Use>>): void {
    const written = ids.at(ids.count() - 1);
    ids.truncate(0);
    ids.append(written);
}

// At a common handoff the role of a use is determined by its ordinal.
// A slot filled directly by another child in the same group contradicts it.
function fromSibling(code: Verified, makers: Fillers, inputs: List<InputUse>, edge: Child, use: Use): boolean {
    const slot = use.subject;
    if (!is<Id<Slot>>(slot) || !isTemporary(code.body.slot(slot))) {
        return false;
    }
    const source = makers.source(slot);
    if (source === null) {
        return false;
    }
    const node = code.body.structure().link(source).point.node;
    if (!is<ExpressionRef>(node) || sameNode(node, edge.expression)) {
        return false;
    }
    const parent = rowAt(inputs, node.position).parent;
    return parent !== null && sameNode(parent, edge.take.node);
}

export function bindOperands(
    code: Verified,
    sources: OperandSources,
    consumers: List<Child>,
    operations: IdList<OperationRow>,
    inputs: mut<List<InputUse>>,
): boolean {
    const count = rowCount(consumers);
    if (count === 0) {
        return true;
    }
    let cursor: uint32 = 0;
    for (let i: uint32 = 0; i < operations.count(); i += 1) {
        const id = operations.at(i);
        if (!code.reached(id)) {
            continue;
        }
        const operation = code.body.row(id).operation;
        if (is<Complete>(operation)) {
            // The receiver changes state after the field writes. It is not another input.
            continue;
        }
        let ids = operandIds(code, id);
        if (is<Join | ArrayBuild>(operation)) {
            if (cursor !== 0 || ids.count() !== count) {
                return false;
            }
        } else if (is<Call>(operation)) {
            const size = is<ValueTarget>(operation.target) ? operation.inputs.count + 1 : operation.inputs.count;
            if (ids.count() !== size || cursor !== 0) {
                return false;
            }
            if (count !== size) {
                const at = code.body.structure().link(id).point;
                if (count !== 1 || !installation(code, sources.makers, at, operation, rowAt(consumers, 0))) {
                    return false;
                }
                onlyFinal(ids);
            }
        } else if (is<Arithmetic | OpenCompute>(operation) && ids.count() === 2 && count === 1) {
            if (!savedLeft(code, sources.makers, code.body.structure().link(id).point, operation)) {
                return false;
            }
            onlyFinal(ids);
        }
        if (ids.count() === 0) {
            continue;
        }
        if (cursor === count) {
            cursor = 0;
        }
        if (ids.count() > count - cursor) {
            return false;
        }
        for (let j: uint32 = 0; j < ids.count(); j += 1) {
            const edge = rowAt(consumers, cursor);
            const key = ids.at(j);
            const use = code.use(key);
            const parent = rowAt(inputs, edge.expression.position).parent;
            if (is<Call | Join | ArrayBuild>(operation) && fromSibling(code, sources.makers, inputs, edge, use)) {
                return false;
            }
            if (!sources.accepts(code, edge, parent, use)) {
                return false;
            }
            const child = edge.expression.position;
            const subject = use.subject;
            if (is<Id<Place>>(subject) && rowAt(inputs, child).place === null) {
                editRow(inputs, child).location(subject);
            }
            editRow(inputs, child).uses.append(key);
            cursor += 1;
        }
    }
    return cursor === 0 || cursor === count;
}
