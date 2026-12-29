import { Id } from "../../../base/identity/id.js";
import { PairIndex } from "../../../base/identity/pair-index.js";
import { AppendRange, Cast, Coalesce, Conditional, Construct, Prefix } from "../../../core/bodies/expressions.js";
import type { Child, Structure } from "../../../core/bodies/links.js";
import { Store } from "../../../core/bodies/statements.js";
import {
    type BodyStamp,
    ExpressionRef,
    Install,
    type Point,
    StatementRef,
    Test,
} from "../../../core/bodies/structure.js";
import { Arm, type Verified } from "../../../core/bodies/verified.js";
import { Call } from "../../../core/operations/call.js";
import { Choose } from "../../../core/operations/control.js";
import { listAppend, ListAction, MachineTarget } from "../../../core/operations/machine.js";
import type { OperationId, OperationRow } from "../../../core/operations/operation.js";
import { Copy, Write } from "../../../core/operations/transfer.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount } from "../../../platform/list.js";

function matches(point: Point, at: Point): boolean {
    const first = point.node;
    const second = at.node;
    if (point.phase !== at.phase) {
        return false;
    }
    if (is<StatementRef>(first)) {
        return (
            is<StatementRef>(second) && first.owner.serial === second.owner.serial && first.position === second.position
        );
    }
    return (
        is<ExpressionRef>(second) && first.owner.serial === second.owner.serial && first.position === second.position
    );
}

// A conversion can surround a conditional, or surround the construction on one arm.
function valueOf(tree: Structure, input: ExpressionRef): ExpressionRef {
    let value = input;
    for (let i: uint32 = 0; i < rowCount(tree.expressions); i += 1) {
        if (value.owner.serial !== tree.owner.serial) {
            throw new Error("Foreign list prefix");
        }
        const row = rowAt(tree.expressions, value.position);
        if (is<Cast<Child>>(row.kind)) {
            value = row.kind.value.expression;
        } else if (is<Prefix<Child>>(row.kind)) {
            value = row.kind.result.expression;
        } else {
            return value;
        }
    }
    throw new Error("Cyclic list prefix");
}

function branch(tree: Structure, value: ExpressionRef, source: Arm): ExpressionRef {
    const row = rowAt(tree.expressions, value.position);
    const test = is<Conditional<Child>>(row.kind)
        ? row.kind.test.decision
        : is<Coalesce<Child>>(row.kind)
          ? row.kind.left.decision
          : null;
    if (test === null || !matches(test, tree.link(source.choice).point)) {
        throw new Error("Wrong list prefix test");
    }
    const subject = test.node;
    const install = tree.link(source.store).point;
    const arm = install.node;
    if (
        !is<ExpressionRef>(subject) ||
        subject.owner.serial !== tree.owner.serial ||
        !is<Test>(rowAt(rowAt(tree.expressions, subject.position).site.phases, test.phase)) ||
        !is<ExpressionRef>(arm) ||
        arm.owner.serial !== tree.owner.serial ||
        arm.position !== value.position ||
        !is<Install>(rowAt(row.site.phases, install.phase))
    ) {
        throw new Error("Wrong list prefix decision or arm installation");
    }
    if (is<Conditional<Child>>(row.kind)) {
        return source.yes ? row.kind.yes.expression : row.kind.no.expression;
    }
    if (is<Coalesce<Child>>(row.kind)) {
        return source.yes ? row.kind.left.expression : row.kind.fallback.expression;
    }
    throw new Error("Missing list prefix choice");
}

class Supply implements ImplicitlyCopyable {
    readonly step: OperationId;
    readonly value: ExpressionRef;

    constructor(step: OperationId, value: ExpressionRef) {
        this.step = step;
        this.value = value;
    }
}

export class Growth {
    private readonly proof: BodyStamp;
    private readonly owner: BodyStamp;
    private stores: PairIndex;

    constructor(code: Verified, owner: BodyStamp) {
        this.proof = code.body.structure().owner;
        this.owner = owner;
        this.stores = new PairIndex();
        for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
            const write = new Id<OperationRow>(i);
            const steps = code.prefix(write);
            for (let j: uint32 = 0; j < steps.count; j += 1) {
                const step = code.prefixRow(code.at(steps, j));
                // Copy permissions belong to joins. Only a list append can give at an installation.
                if (step.canGive && !is<Copy>(code.body.row(step.step).operation)) {
                    this.collect(code, write);
                    break;
                }
            }
        }
    }

    private collect(this: mut<Growth>, code: Verified, write: OperationId): void {
        const tree = code.body.structure();
        const at = tree.link(write).point;
        const store = at.node;
        if (
            !is<StatementRef>(store) ||
            store.owner.serial !== this.proof.serial ||
            !is<Write>(code.body.row(write).operation)
        ) {
            throw new Error("Missing list destination");
        }
        const row = rowAt(tree.statements, store.position);
        if (
            !is<Store<Child>>(row.kind) ||
            !matches(row.kind.install, at) ||
            !is<Install>(rowAt(row.site.phases, at.phase))
        ) {
            throw new Error("Wrong list destination installation");
        }

        // The first step supplies the write. Follow only its verified edges, never
        // a search through the other children of a construction or conditional.
        const steps = code.prefix(write);
        let positions = new PairIndex();
        for (let i: uint32 = 0; i < steps.count; i += 1) {
            const step = code.prefixRow(code.at(steps, i));
            if (positions.insert(step.step.position, 0, i) !== null) {
                throw new Error("Duplicate list prefix step");
            }
        }
        let pending = createList<Supply>();
        const root = code.prefixRow(code.at(steps, 0));
        appendRow(pending, new Supply(root.step, valueOf(tree, row.kind.value.expression)));
        let visited: uint32 = 0;
        while (rowCount(pending) !== 0) {
            const current = popRow(pending);
            const index = positions.lookup(current.step.position, 0);
            if (index === null || index === steps.count) {
                throw new Error("Missing or repeated list prefix source");
            }
            positions.replaceAt(index, steps.count);
            visited += 1;
            const step = code.prefixRow(code.at(steps, index));
            const op = code.body.row(step.step).operation;
            if (step.canGive) {
                if (!is<Call>(op)) {
                    throw new Error("Wrong list prefix operation");
                }
                const target = op.target;
                if (
                    !is<MachineTarget>(target) ||
                    !is<ListAction>(target.operation) ||
                    !listAppend.same(target.operation.action)
                ) {
                    throw new Error("Wrong list prefix call");
                }
                this.record(tree, current, store);
            }
            for (let j: uint32 = 0; j < step.sources.count; j += 1) {
                const source = code.source(code.at(step.sources, j));
                if (is<Arm>(source)) {
                    if (
                        !source.choice.same(step.step) ||
                        !is<Choose>(op) ||
                        !is<Write>(code.body.row(source.store).operation)
                    ) {
                        throw new Error("Mismatched list prefix arm");
                    }
                    const value = branch(tree, current.value, source);
                    appendRow(pending, new Supply(source.store, valueOf(tree, value)));
                } else {
                    if (is<Choose>(op)) {
                        throw new Error("Missing list prefix arm");
                    }
                    appendRow(pending, new Supply(source.step, current.value));
                }
            }
        }
        if (visited !== steps.count) {
            throw new Error("Disconnected list prefix");
        }
    }

    private record(this: mut<Growth>, tree: Structure, source: Supply, store: StatementRef): void {
        const at = tree.link(source.step).point;
        const value = source.value;
        const row = rowAt(tree.expressions, value.position);
        const node = at.node;
        if (
            !is<ExpressionRef>(node) ||
            node.owner.serial !== this.proof.serial ||
            node.position !== value.position ||
            !is<Install>(rowAt(row.site.phases, at.phase)) ||
            !is<Construct<Child>>(row.kind) ||
            rowCount(row.kind.parts) === 0
        ) {
            throw new Error("Wrong list prefix construction");
        }
        const first = rowAt(row.kind.parts, 0);
        if (
            !is<AppendRange<Child>>(first) ||
            !matches(first.install, at) ||
            this.stores.insert(value.position, at.phase, store.position) !== null
        ) {
            throw new Error("Missing or conflicting leading spread");
        }
    }

    at(point: Point): StatementRef | null {
        const node = point.node;
        if (is<StatementRef>(node)) {
            if (node.owner.serial !== this.proof.serial) {
                throw new Error("Foreign growth point");
            }
            return null;
        }
        if (node.owner.serial !== this.proof.serial) {
            throw new Error("Foreign growth point");
        }
        const store = this.stores.lookup(node.position, point.phase);
        return store === null ? null : new StatementRef(this.owner, store);
    }
}
