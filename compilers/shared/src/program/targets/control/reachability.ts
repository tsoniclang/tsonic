import { Id } from "../../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { Edge, wayNo, wayYes } from "../../../core/bodies/edge.js";
import { type ExpressionKind, Coalesce, Conditional, ShortCircuit } from "../../../core/bodies/expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../../core/bodies/links.js";
import { Possible } from "../../../core/bodies/release.js";
import { type StatementKind, Sequence, Store } from "../../../core/bodies/statements.js";
import { ExpressionRef, type Occurrence, type Point } from "../../../core/bodies/structure.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import type { Target } from "../../../core/operations/call.js";
import { type borrow, Error, is, move, type mut, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import type { Observations } from "./observations.js";

// A literal or a place may need no operation. A linked but excluded
// operation is different evidence and cannot inherit its parent's entry.
const absent: uint32 = 0;
const excluded: uint32 = 1;
const reached: uint32 = 2;

function taken(view: Observations, decision: Point | null, yes: boolean): uint32 {
    if (decision === null) {
        throw new Error("Missing operand decision");
    }
    const way = yes ? wayYes : wayNo;
    for (let i: uint32 = 0; i < view.points.count(decision); i += 1) {
        const starts = view.code.starts(view.points.operation(decision, i));
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const id = view.code.at(starts, j);
            const edge = view.code.start(id).site;
            if (is<Edge>(edge) && edge.way.same(way) && is<Possible>(view.code.answer(id))) {
                return reached;
            }
        }
    }
    return excluded;
}

function operand(view: Observations, child: ExpressionRef, parent: Occurrence): uint32 {
    const tree = view.code.body.structure();
    if (is<ExpressionRef>(parent)) {
        const kind: borrow<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation> = rowAt(
            tree.expressions,
            parent.position,
        ).kind;
        if (is<Conditional<Child>>(kind) && child.position !== kind.test.expression.position) {
            return taken(view, kind.test.decision, child.position === kind.yes.expression.position);
        }
        if (is<ShortCircuit<Child>>(kind) && child.position === kind.right.expression.position) {
            return taken(view, kind.left.decision, !kind.decisive);
        }
        if (is<Coalesce<Child>>(kind) && child.position === kind.fallback.expression.position) {
            return taken(view, kind.left.decision, false);
        }
    } else {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, parent.position).kind;
        if (is<Store<Child>>(kind) && kind.condition !== null && child.position === kind.value.expression.position) {
            return taken(view, kind.condition.decision, kind.condition.when);
        }
    }
    return absent;
}

function sequences(view: Observations, statements: mut<Uint32Vector>): void {
    const tree = view.code.body.structure();
    statements.replace(tree.root.position, reached);
    for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
        const kind: borrow<StatementKind<Child, Pause, Point>> = rowAt(tree.statements, i).kind;
        if (!is<Sequence>(kind)) {
            continue;
        }
        // An uninitialized declaration shares a control position with
        // the following work. It emits no proof operation of its own.
        let next = statements.at(i);
        for (let j = rowCount(kind.children); j !== 0; j -= 1) {
            const child = rowAt(kind.children, j - 1).position;
            if (statements.at(child) === absent) {
                statements.replace(child, next);
            } else {
                next = statements.at(child);
            }
        }
    }
}

export class Reachability {
    private readonly statements: Uint32Vector;
    private readonly expressions: Uint32Vector;

    constructor(view: Observations) {
        const tree = view.code.body.structure();
        let statements = zeros(rowCount(tree.statements));
        let expressions = zeros(rowCount(tree.expressions));
        // Each occurrence advances at most twice, even for a deep operand chain.
        const allOperations = view.code.body.operationCount();
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const id = new Id<OperationRow>(i);
            const mark = view.code.reached(id) ? reached : excluded;
            let node = tree.link(id).point.node;
            while (is<ExpressionRef>(node) && expressions.at(node.position) < mark) {
                expressions.replace(node.position, mark);
                node = view.points.parent(node);
            }
            if (!is<ExpressionRef>(node) && statements.at(node.position) < mark) {
                statements.replace(node.position, mark);
            }
        }
        sequences(view, statements);
        let pending = new Uint32Vector(rowCount(tree.expressions));
        for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
            let node: Occurrence = new ExpressionRef(tree.owner, i);
            while (is<ExpressionRef>(node) && expressions.at(node.position) === absent) {
                const parent = view.points.parent(node);
                const choice = operand(view, node, parent);
                if (choice !== absent) {
                    expressions.replace(node.position, choice);
                    break;
                }
                pending.append(node.position);
                node = parent;
            }
            const mark = is<ExpressionRef>(node) ? expressions.at(node.position) : statements.at(node.position);
            while (pending.count() !== 0) {
                expressions.replace(pending.pop(), mark);
            }
        }
        this.statements = move(statements);
        this.expressions = move(expressions);
    }

    entered(node: Occurrence): boolean {
        const mark = is<ExpressionRef>(node) ? this.expressions.at(node.position) : this.statements.at(node.position);
        return mark === reached;
    }
}
