import { Id } from "../../../base/identity/id.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Edge, wayCompleted, wayFailed } from "../../../core/bodies/edge.js";
import { Empty, Possible, type StartId } from "../../../core/bodies/release.js";
import type { Child, Pause } from "../../../core/bodies/links.js";
import { Loop, Sequence, Traversal } from "../../../core/bodies/statements.js";
import { ExpressionRef, type Point, ProofOnly } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import { Call } from "../../../core/operations/call.js";
import { Bound } from "../../../core/operations/compute.js";
import { Leave, Loop as Repeat, Scope } from "../../../core/operations/control.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { Write } from "../../../core/operations/transfer.js";
import { is, move, type uint32 } from "../../../platform/core.js";
import { rowAt, rowCount } from "../../../platform/list.js";
import type { Outline } from "../../rows/outline.js";
import type { Actions } from "./exits.js";

function proofOnly(code: Verified, point: Point): boolean {
    const tree = code.body.structure();
    const node = point.node;
    if (is<ExpressionRef>(node)) {
        return is<ProofOnly>(rowAt(rowAt(tree.expressions, node.position).site.phases, point.phase));
    }
    return is<ProofOnly>(rowAt(rowAt(tree.statements, node.position).site.phases, point.phase));
}

export function carriesWork(code: Verified, actions: Actions, id: StartId): boolean {
    const answer = code.answer(id);
    if (!is<Possible>(answer)) {
        return false;
    }
    const head = code.route(answer.route).first;
    return head !== null && actions.suffix(head);
}

// The final operation inside a round need not belong to the traversal.
// Its scope owner distinguishes release of an item from leaving the loop.
function loopExit(code: Verified, outline: Outline, scope: ScopeId): Point | null {
    const owner = outline.owner(outline.scope(scope));
    if (owner === 0) {
        return null;
    }
    const id = new Id<OperationRow>(owner - 1);
    const op = code.body.row(id).operation;
    const tree = code.body.structure();
    const node = tree.link(id).point.node;
    if (!is<Scope>(op) || !op.mark.same(scope) || is<ExpressionRef>(node)) {
        return null;
    }
    const statement = rowAt(tree.statements, node.position);
    const parent = outline.owner(outline.spot(id).block);
    if (parent !== 0) {
        const outer = new Id<OperationRow>(parent - 1);
        if (is<Repeat>(code.body.row(outer).operation)) {
            const loop = tree.link(outer).point.node;
            if (!is<ExpressionRef>(loop) && loop.position === node.position) {
                return is<Traversal<Child, Pause, Point>>(statement.kind) ? statement.kind.onContinue : null;
            }
        }
    }
    if (is<Loop<Child>>(statement.kind)) {
        return statement.kind.onBreak;
    }
    if (is<Traversal<Child, Pause, Point>>(statement.kind)) {
        return statement.kind.onBreak;
    }
    return null;
}

// An operation can finish a statement and exit a surrounding scope at
// the same time. The start carries the exact scopes, even for a final
// declaration whose last operation only groups expression temporaries.
export class SignalOwners {
    private readonly sequences: Uint32Vector;

    constructor(code: Verified) {
        const tree = code.body.structure();
        let sequences = zeros(code.body.scopeCount());
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const row = rowAt(tree.statements, i);
            if (is<Sequence>(row.kind)) {
                const proof = rowAt(tree.scopes, row.kind.scope.position).proof;
                const at = sequences.at(proof.position);
                sequences.replace(proof.position, at === 0 ? i + 1 : rowCount(tree.statements) + 1);
            }
        }
        this.sequences = move(sequences);
    }

    point(code: Verified, actions: Actions, id: StartId, linked: Point, outline: Outline): Point | null {
        const site = code.start(id).site;
        const tree = code.body.structure();
        if (is<Empty>(site) || (is<Edge>(site) && site.way.same(wayCompleted))) {
            const run = code.exits(id);
            for (let i: uint32 = 0; i < run.count; i += 1) {
                const exit = code.exit(code.at(run, i));
                const number = this.sequences.at(exit.scope.position);
                if (number === 0) {
                    if (proofOnly(code, linked) && carriesWork(code, actions, id)) {
                        const loop = loopExit(code, outline, exit.scope);
                        if (loop !== null) {
                            return loop;
                        }
                    }
                    continue;
                }
                if (number > rowCount(tree.statements)) {
                    return null;
                }
                const row = rowAt(tree.statements, number - 1);
                if (!is<Sequence>(row.kind) || proofOnly(code, row.kind.fallthrough)) {
                    return null;
                }
                return row.kind.fallthrough;
            }
        }
        if (proofOnly(code, linked) && carriesWork(code, actions, id)) {
            return null;
        }
        return linked;
    }
}

// Validate the link in the opposite direction as well. A missing failure
// cannot be represented as a phase on which failure is inapplicable.
export function coversSignals(code: Verified): boolean {
    for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
        const op = code.body.row(id).operation;
        if (proofOnly(code, code.body.structure().link(id).point) && (is<Call | Write | Bound>(op) || code.fails(id))) {
            return false;
        }
        const run = code.starts(id);
        let complete = false;
        let failed = false;
        for (let i: uint32 = 0; i < run.count; i += 1) {
            const at = code.start(code.at(run, i)).site;
            if (is<Edge>(at)) {
                if (!at.operation.same(id)) {
                    return false;
                }
                complete = complete || at.way.same(wayCompleted);
                failed = failed || at.way.same(wayFailed);
            }
        }
        if (
            (!complete && code.completes(id)) ||
            (!failed && code.fails(id) && !is<Leave>(code.body.row(id).operation))
        ) {
            return false;
        }
    }
    return true;
}
