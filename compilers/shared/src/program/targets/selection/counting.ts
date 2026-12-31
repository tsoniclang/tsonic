import { Id } from "../../../base/identity/id.js";
import { zeros, type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { Compare, Literal, Read, Scalar } from "../../../core/bodies/expressions.js";
import type { Child } from "../../../core/bodies/links.js";
import { Declare, type Loop, Store, Update } from "../../../core/bodies/statements.js";
import { BindingRef, type BodyStamp, ExpressionRef, StatementRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { OperationRow } from "../../../core/operations/operation.js";
import { Borrow, Move, Write } from "../../../core/operations/transfer.js";
import { ScalarConstant } from "../../../core/storage/constant.js";
import { type Slot } from "../../../core/storage/slot.js";
import { type ImplicitlyCopyable, is, move, type uint32 } from "../../../platform/core.js";
import { rowAt } from "../../../platform/list.js";
import { floating } from "../../../types/domains/domains.js";
import { relationLess } from "../../../types/domains/operators.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";

export class CountedLoop implements ImplicitlyCopyable {
    readonly counter: BindingRef;
    readonly start: ExpressionRef;
    readonly end: ExpressionRef;
    readonly step: uint32;
    constructor(counter: BindingRef, start: ExpressionRef, end: ExpressionRef) {
        this.counter = counter;
        this.start = start;
        this.end = end;
        this.step = 1;
    }
}

function directRead(code: Verified, child: Child): BindingRef | null {
    const row = rowAt(code.body.structure().expressions, child.expression.position);
    if (is<Read>(row.kind) && is<BindingRef>(row.kind.root)) {
        return row.kind.root;
    }
    return null;
}

function reads(code: Verified, child: Child, counter: BindingRef): boolean {
    const read = directRead(code, child);
    return read !== null && read.position === counter.position;
}

function one(program: Program, code: Verified, child: Child, type: TypeId): boolean {
    const row = rowAt(code.body.structure().expressions, child.expression.position);
    if (!row.type.same(type) || !is<Literal>(row.kind)) {
        return false;
    }
    const value = program.value(row.kind.constant);
    return is<ScalarConstant>(value) && value.value.bits.fits(1) && value.value.bits.word3 === 1;
}

function increment(program: Program, code: Verified, step: StatementRef, counter: BindingRef, type: TypeId): boolean {
    const tree = code.body.structure();
    const row = rowAt(tree.statements, step.position);
    if (is<Update<Child>>(row.kind)) {
        return (
            reads(code, row.kind.place, counter) &&
            row.kind.operation.operator.label === "Add" &&
            one(program, code, row.kind.right, type)
        );
    }
    if (!is<Store<Child>>(row.kind) || row.kind.condition !== null || !reads(code, row.kind.place, counter)) {
        return false;
    }
    const next = rowAt(tree.expressions, row.kind.value.expression.position);
    if (!next.type.same(type) || !is<Scalar<Child>>(next.kind)) {
        return false;
    }
    const right = next.kind.right;
    return (
        next.kind.operation.operator.label === "Add" &&
        reads(code, next.kind.left, counter) &&
        right !== null &&
        one(program, code, right, type)
    );
}

const several: uint32 = 0xffff_ffff;

// Index the statement responsible for each change. Taking mutable access
// counts at its source, including an alias that the callee could write later.
// The declaration itself starts a fresh lifetime and is not a later change.
export class Counting {
    private readonly changes: Uint32Vector;
    constructor(code: Verified) {
        const tree = code.body.structure();
        let changes = zeros(code.body.slotCount());
        // A counted loop excludes even writes on unreachable paths.
        const allOperations = code.body.operationCount();
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const id = new Id<OperationRow>(i);
            const op = code.body.row(id).operation;
            const place = is<Write>(op)
                ? op.place
                : is<Move>(op)
                  ? op.place
                  : is<Borrow>(op) && op.access.mutable()
                    ? op.place
                    : null;
            if (place === null) {
                continue;
            }
            const slot = code.body.place(place).root;
            if (!is<Id<Slot>>(slot)) {
                continue;
            }
            const node = tree.link(id).point.node;
            if (!is<StatementRef>(node)) {
                changes.replace(slot.position, several);
                continue;
            }
            const definition = rowAt(tree.statements, node.position);
            if (
                is<Write>(op) &&
                is<Declare<Child>>(definition.kind) &&
                rowAt(tree.bindings, definition.kind.binding.position).slot.same(slot)
            ) {
                continue;
            }
            const change = node.position + 1;
            const last = changes.at(slot.position);
            changes.replace(slot.position, last === 0 || last === change ? change : several);
        }
        this.changes = move(changes);
    }

    private bound(code: Verified, end: Child, type: TypeId): boolean {
        const tree = code.body.structure();
        const row = rowAt(tree.expressions, end.expression.position);
        if (!row.type.same(type)) {
            return false;
        }
        if (is<Literal>(row.kind)) {
            return true;
        }
        if (!is<Read>(row.kind)) {
            return false;
        }
        const root = row.kind.root;
        if (!is<BindingRef>(root)) {
            return true;
        }
        const slot = rowAt(tree.bindings, root.position).slot;
        return this.changes.at(slot.position) === 0 && !code.body.slot(slot).content.mutable();
    }

    range(program: Program, code: Verified, owner: BodyStamp, loop: Loop<Child>): CountedLoop | null {
        const first = loop.initial;
        const test = loop.test;
        const step = loop.step;
        if (first === null || test === null || step === null || loop.testAfterBody) {
            return null;
        }
        const tree = code.body.structure();
        const initial = rowAt(tree.statements, first.position);
        const condition = rowAt(tree.expressions, test.expression.position);
        if (
            !is<Declare<Child>>(initial.kind) ||
            !is<Compare<Child>>(condition.kind) ||
            !condition.kind.relation.same(relationLess)
        ) {
            return null;
        }
        const start = initial.kind.initial;
        const counter = initial.kind.binding;
        const local = rowAt(tree.bindings, counter.position);
        const declaration = local.declaration;
        if (
            start === null ||
            declaration === null ||
            declaration.position !== first.position ||
            !reads(code, condition.kind.left, counter)
        ) {
            return null;
        }

        const type = code.body.slot(local.slot).type;
        const domain = program.types.kind(type).domain();
        if (
            domain === null ||
            floating(domain) ||
            !this.bound(code, start, type) ||
            !this.bound(code, condition.kind.right, type) ||
            !increment(program, code, step, counter, type)
        ) {
            return null;
        }
        const change = this.changes.at(local.slot.position);
        if (change !== step.position + 1) {
            return null;
        }
        // With i < end in the same integer domain, i + 1 <= end even
        // for end == MAX. The initializer scope ends with this loop.
        return new CountedLoop(
            new BindingRef(owner, counter.position),
            new ExpressionRef(owner, start.expression.position),
            new ExpressionRef(owner, condition.kind.right.expression.position),
        );
    }
}
