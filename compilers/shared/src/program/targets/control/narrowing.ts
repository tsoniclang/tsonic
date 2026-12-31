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
import type { Child, Structure } from "../../../core/bodies/links.js";
import { Branch, BreakLoop, ContinueLoop, ReturnValue, Sequence, ThrowValue } from "../../../core/bodies/statements.js";
import { BindingRef, ExpressionRef, type StatementRef } from "../../../core/bodies/structure.js";
import { type ImplicitlyCopyable, is, move, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../../../platform/list.js";
import { kindAbsence, kindUnion } from "../../../types/domains/domains.js";
import { relationEqual, relationNotEqual } from "../../../types/domains/operators.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import { Narrowing } from "./bodies.js";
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
// identities and actual member positions, including any dereference.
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
        } else if (!is<ThroughLoan>(a.kind.part) || !is<ThroughLoan>(b.kind.part)) {
            return false;
        }
        left = a.kind.base.expression;
        right = b.kind.base.expression;
    }
}

class Required implements ImplicitlyCopyable {
    readonly expression: ExpressionRef;
    readonly taken: boolean;

    constructor(expression: ExpressionRef, taken: boolean) {
        this.expression = expression;
        this.taken = taken;
    }
}

function absence(view: Observations, id: ExpressionRef): boolean {
    const tree = view.code.body.structure();
    const row = rowAt(tree.expressions, subject(tree, id).position);
    return is<Literal>(row.kind) && view.program.types.kind(row.type).same(kindAbsence);
}

// Exclude an alternative only by a test that necessarily ran with this
// outcome. A false conjunction or a true disjunction has two possible paths.
function excludes(view: Observations, base: ExpressionRef, required: Required, type: TypeId): boolean {
    const tree = view.code.body.structure();
    let work = createList<Required>();
    appendRow(work, required);
    while (rowCount(work) !== 0) {
        const step = popRow(work);
        const row = rowAt(tree.expressions, step.expression.position);
        if (is<Negate<Child>>(row.kind)) {
            appendRow(work, new Required(row.kind.value.expression, !step.taken));
        } else if (is<ShortCircuit<Child>>(row.kind)) {
            if (step.taken !== row.kind.decisive) {
                appendRow(work, new Required(row.kind.right.expression, step.taken));
                appendRow(work, new Required(row.kind.left.expression, step.taken));
            }
        } else if (is<TypeTest<Child>>(row.kind)) {
            if (!sameSubject(view, base, row.kind.value.expression)) {
                continue;
            }
            let member = false;
            for (let i: uint32 = 0; i < rowCount(row.kind.types); i += 1) {
                if (type.same(rowAt(row.kind.types, i))) {
                    member = true;
                    break;
                }
            }
            if (member !== step.taken) {
                return true;
            }
        } else if (is<Compare<Child>>(row.kind)) {
            const equal = row.kind.relation.same(relationEqual);
            if (!equal && !row.kind.relation.same(relationNotEqual)) {
                continue;
            }
            const left = row.kind.left.expression;
            const right = row.kind.right.expression;
            if (
                (absence(view, right) && sameSubject(view, base, left)) ||
                (absence(view, left) && sameSubject(view, base, right))
            ) {
                if (view.program.types.kind(type).same(kindAbsence) !== (equal === step.taken)) {
                    return true;
                }
            }
        }
    }
    return false;
}

function proven(view: Observations, base: ExpressionRef, type: TypeId, test: Child, taken: boolean): Narrowing | null {
    const decision = test.decision;
    const source = rowAt(
        view.code.body.structure().expressions,
        subject(view.code.body.structure(), base).position,
    ).type;
    if (decision === null || !view.program.types.kind(source).same(kindUnion)) {
        return null;
    }
    const required = new Required(test.expression, taken);
    let present = false;
    for (let i: uint32 = 0; i < view.program.types.partCount(source); i += 1) {
        const arm = view.program.types.part(source, i);
        if (arm.same(type)) {
            present = true;
        } else if (!excludes(view, base, required, arm)) {
            return null;
        }
    }
    return present && !excludes(view, base, required, type) ? new Narrowing(view.point(decision), taken) : null;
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
        let current = id;
        let parent = view.points.parent(id);
        while (is<ExpressionRef>(parent)) {
            const owner = rowAt(tree.expressions, parent.position);
            if (is<Conditional<Child>>(owner.kind) && current.position !== owner.kind.test.expression.position) {
                const taken = current.position === owner.kind.yes.expression.position;
                const link = proven(view, base, type, owner.kind.test, taken);
                if (link !== null) {
                    return link;
                }
            } else if (
                is<ShortCircuit<Child>>(owner.kind) &&
                current.position === owner.kind.right.expression.position
            ) {
                const link = proven(view, base, type, owner.kind.left, !owner.kind.decisive);
                if (link !== null) {
                    return link;
                }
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
                const link = proven(view, base, type, choice.kind.test, way === 1);
                if (link !== null) {
                    return link;
                }
            }
        }
        return null;
    }
}
