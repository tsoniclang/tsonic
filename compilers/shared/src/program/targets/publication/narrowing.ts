import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import {
    ArmValue,
    Cast,
    Compare,
    Conditional,
    Field,
    Literal,
    Negate,
    Projection,
    Read,
    ShortCircuit,
    ThroughLoan,
    TypeTest,
} from "../../../core/bodies/expressions.js";
import type { Child, Pause, Structure } from "../../../core/bodies/links.js";
import {
    Branch,
    BreakLoop,
    ContinueLoop,
    Loop,
    Protected,
    ReturnValue,
    Sequence,
    ThrowValue,
    Traversal,
} from "../../../core/bodies/statements.js";
import { BindingRef, ExpressionRef, type Point, type StatementRef } from "../../../core/bodies/structure.js";
import { type ImplicitlyCopyable, is, move, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { kindAbsence, kindUnion } from "../../../types/domains/domains.js";
import { relationEqual, relationNotEqual } from "../../../types/domains/operators.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { Narrowing } from "../control/bodies.js";
import type { Observations } from "./observations.js";

// A view of fewer alternatives can appear inside the second test of a chain.
// It still tests the same place. Never cross a conversion or a delivery.
function subject(tree: Structure, at: ExpressionRef): ExpressionRef {
    let current = at;
    while (true) {
        const row = rowAt(tree.expressions, current.position);
        if (!is<Cast<Child>>(row.kind) || row.kind.numeric !== null || row.kind.delivery !== null) {
            return current;
        }
        current = row.kind.value.expression;
    }
}

// A stable path has no user computation to perform a second time. Compare
// identities, fixed fields, already selected arms and dereferences.
function sameSubject(view: Observations, base: ExpressionRef, other: ExpressionRef): boolean {
    const tree = view.code.body.structure();
    let left = subject(tree, base);
    let right = subject(tree, other);
    while (true) {
        const a = rowAt(tree.expressions, left.position);
        const b = rowAt(tree.expressions, right.position);
        if (!a.type.same(b.type)) {
            return false;
        }
        if (is<Read>(a.kind) && is<Read>(b.kind)) {
            const first = a.kind.root;
            const second = b.kind.root;
            if (!is<BindingRef>(first) || !is<BindingRef>(second) || first.position !== second.position) {
                return false;
            }
            const slot = rowAt(tree.bindings, first.position).slot;
            const state = view.homes.state(slot);
            return state.stable && !state.captured && !state.suspended;
        }
        if (!is<Projection<Child>>(a.kind) || !is<Projection<Child>>(b.kind)) {
            return false;
        }
        if (is<Field>(a.kind.part) && is<Field>(b.kind.part)) {
            if (a.kind.part.position !== b.kind.part.position) {
                return false;
            }
        } else if (is<ArmValue>(a.kind.part) && is<ArmValue>(b.kind.part)) {
            if (!a.kind.part.type.same(b.kind.part.type)) {
                return false;
            }
        } else if (!is<ThroughLoan>(a.kind.part) || !is<ThroughLoan>(b.kind.part)) {
            return false;
        }
        left = a.kind.base.expression;
        right = b.kind.base.expression;
    }
}

class Required implements ImplicitlyCopyable {
    readonly test: Child;
    readonly taken: boolean;

    constructor(test: Child, taken: boolean) {
        this.test = test;
        this.taken = taken;
    }
}

class Remainder implements ImplicitlyCopyable {
    readonly right: ExpressionRef;
    readonly taken: boolean;
    readonly both: boolean;

    constructor(right: ExpressionRef, taken: boolean, both: boolean) {
        this.right = right;
        this.taken = taken;
        this.both = both;
    }
}

function absence(view: Observations, id: ExpressionRef): boolean {
    const tree = view.code.body.structure();
    const row = rowAt(tree.expressions, subject(tree, id).position);
    return is<Literal>(row.kind) && view.program.types.kind(row.type).same(kindAbsence);
}

function excludesAt(view: Observations, base: ExpressionRef, at: ExpressionRef, taken: boolean, type: TypeId): boolean {
    const row = rowAt(view.code.body.structure().expressions, at.position);
    if (is<TypeTest<Child>>(row.kind)) {
        if (!sameSubject(view, base, row.kind.value.expression)) {
            return false;
        }
        for (let i: uint32 = 0; i < rowCount(row.kind.types); i += 1) {
            if (type.same(rowAt(row.kind.types, i))) {
                return !taken;
            }
        }
        return taken;
    }
    if (!is<Compare<Child>>(row.kind)) {
        return false;
    }
    const equal = row.kind.relation.same(relationEqual);
    if (!equal && !row.kind.relation.same(relationNotEqual)) {
        return false;
    }
    const left = row.kind.left.expression;
    const right = row.kind.right.expression;
    const tested =
        (absence(view, right) && sameSubject(view, base, left)) ||
        (absence(view, left) && sameSubject(view, base, right));
    return tested && view.program.types.kind(type).same(kindAbsence) !== (equal === taken);
}

// On a decisive outcome either side can be responsible. On the other
// outcome both tests ran. Walk without recursion and skip a right side
// when the left already determines the exclusion.
function excludes(view: Observations, base: ExpressionRef, required: Required, type: TypeId): boolean {
    const tree = view.code.body.structure();
    let pending = createList<Remainder>();
    let current = required.test.expression;
    let taken = required.taken;
    while (true) {
        const row = rowAt(tree.expressions, current.position);
        if (is<Negate<Child>>(row.kind)) {
            current = row.kind.value.expression;
            taken = !taken;
            continue;
        }
        if (is<ShortCircuit<Child>>(row.kind)) {
            appendRow(pending, new Remainder(row.kind.right.expression, taken, taken === row.kind.decisive));
            current = row.kind.left.expression;
            continue;
        }
        const excluded = excludesAt(view, base, current, taken, type);
        while (true) {
            if (rowCount(pending) === 0) {
                return excluded;
            }
            const next = popRow(pending);
            if (excluded === next.both) {
                current = next.right;
                taken = next.taken;
                break;
            }
        }
    }
}

function proven(view: Observations, base: ExpressionRef, type: TypeId, path: List<Required>): Narrowing | null {
    if (rowCount(path) === 0) {
        return null;
    }
    const tree = view.code.body.structure();
    const source = rowAt(tree.expressions, subject(tree, base).position).type;
    if (!view.program.types.kind(source).same(kindUnion)) {
        return null;
    }
    let nearest = rowCount(path);
    let present = false;
    for (let i: uint32 = 0; i < view.program.types.partCount(source); i += 1) {
        const arm = view.program.types.part(source, i);
        let excluded = false;
        for (let j: uint32 = 0; j < rowCount(path); j += 1) {
            const step = rowAt(path, j);
            if (step.test.decision !== null && excludes(view, base, step, arm)) {
                excluded = true;
                if (j < nearest) {
                    nearest = j;
                }
                break;
            }
        }
        if (arm.same(type)) {
            if (excluded) {
                return null;
            }
            present = true;
        } else if (!excluded) {
            return null;
        }
    }
    if (!present || nearest === rowCount(path)) {
        return null;
    }
    const step = rowAt(path, nearest);
    const decision = step.test.decision;
    return decision === null ? null : new Narrowing(view.point(decision), step.taken);
}

// Only a direct exit proves that the sibling's outcome is required in the
// rest of this sequence. An exit nested inside another choice is insufficient.
function leaves(tree: Structure, arm: StatementRef | null): boolean {
    let current = arm;
    while (current !== null) {
        const row = rowAt(tree.statements, current.position);
        if (!is<Sequence>(row.kind)) {
            return is<ReturnValue<Child> | ThrowValue<Child> | BreakLoop | ContinueLoop>(row.kind);
        }
        const count = rowCount(row.kind.children);
        current = count === 0 ? null : rowAt(row.kind.children, count - 1);
    }
    return false;
}

export class Narrowings {
    // Each link names a containing statement or an earlier branch whose
    // other arm left this sequence. Zero ends the chain.
    private readonly prior: Uint32Vector;
    private readonly outcome: Uint32Vector;

    constructor(view: Observations) {
        const tree = view.code.body.structure();
        let prior = zeros(rowCount(tree.statements));
        let outcome = zeros(rowCount(tree.statements));
        for (let i: uint32 = 0; i < rowCount(tree.statements); i += 1) {
            const row = rowAt(tree.statements, i);
            if (is<Branch<Child>>(row.kind)) {
                prior.replace(row.kind.yes.position, i + 1);
                outcome.replace(row.kind.yes.position, 1);
                const no = row.kind.no;
                if (no !== null) {
                    prior.replace(no.position, i + 1);
                    outcome.replace(no.position, 2);
                }
            } else if (is<Loop<Child>>(row.kind)) {
                // The loop contributes no outcome. sameSubject checks stability
                // for the entire body, including writes on a later iteration.
                const initial = row.kind.initial;
                const step = row.kind.step;
                if (initial !== null) {
                    prior.replace(initial.position, i + 1);
                }
                prior.replace(row.kind.body.position, i + 1);
                if (step !== null) {
                    prior.replace(step.position, i + 1);
                }
            } else if (is<Protected>(row.kind)) {
                // Only the protected body enters through the enclosing edge.
                prior.replace(row.kind.body.position, i + 1);
            } else if (is<Traversal<Child, Pause, Point>>(row.kind)) {
                prior.replace(row.kind.body.position, i + 1);
            } else if (is<Sequence>(row.kind)) {
                let parent = i;
                let way: uint32 = 0;
                for (let j: uint32 = 0; j < rowCount(row.kind.children); j += 1) {
                    const child = rowAt(row.kind.children, j);
                    prior.replace(child.position, parent + 1);
                    outcome.replace(child.position, way);
                    const item = rowAt(tree.statements, child.position);
                    if (is<Branch<Child>>(item.kind)) {
                        const yes = leaves(tree, item.kind.yes);
                        if (yes !== leaves(tree, item.kind.no)) {
                            parent = child.position;
                            way = yes ? 2 : 1;
                        }
                    }
                }
            }
        }
        this.prior = move(prior);
        this.outcome = move(outcome);
    }

    at(view: Observations, id: ExpressionRef): Narrowing | null {
        const tree = view.code.body.structure();
        const row = rowAt(tree.expressions, id.position);
        if (!is<Projection<Child>>(row.kind) || !is<ArmValue>(row.kind.part)) {
            return null;
        }
        const base = row.kind.base.expression;
        const type = row.kind.part.type;
        let path = createList<Required>();
        let current = id;
        let parent = view.points.parent(id);
        while (is<ExpressionRef>(parent)) {
            const owner = rowAt(tree.expressions, parent.position);
            if (is<Conditional<Child>>(owner.kind) && current.position !== owner.kind.test.expression.position) {
                const taken = current.position === owner.kind.yes.expression.position;
                appendRow(path, new Required(owner.kind.test, taken));
            } else if (
                is<ShortCircuit<Child>>(owner.kind) &&
                current.position === owner.kind.right.expression.position
            ) {
                appendRow(path, new Required(owner.kind.left, !owner.kind.decisive));
            }
            current = parent;
            parent = view.points.parent(current);
        }
        let statement = parent.position;
        while (this.prior.at(statement) !== 0) {
            const way = this.outcome.at(statement);
            statement = this.prior.at(statement) - 1;
            const choice = rowAt(tree.statements, statement);
            if (way !== 0 && is<Branch<Child>>(choice.kind)) {
                appendRow(path, new Required(choice.kind.test, way === 1));
            }
        }
        return proven(view, base, type, path);
    }
}
