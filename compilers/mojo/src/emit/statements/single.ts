import { Literal } from "@core/bodies/expressions";
import { Evaluate, Declare, Offer, Sequence, type StatementKind } from "@core/bodies/statements";
import { samePoint } from "@core/bodies/structure";
import type { StatementRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { Suspension, Use, ItemDelivery } from "@program/targets/control/events";
import { kindNever } from "@types/domains/domains";
import { complete } from "../cleanup/entries.js";
import { required, initialValue, writeExpression, writeUse } from "../expressions/expression.js";
import { readInput, deliveredRead, wholeLocal, deliveredType, reserveHome, settle } from "../expressions/places.js";
import { take } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { still } from "../slots/moved.js";
import { declareArrow } from "./arrows.js";
import { offer } from "../suspension/resume.js";
import { InputType, typedInput } from "../values/union.js";
import { Evaluate as Discard, Variable } from "../../tree/statement.js";

export function keepsBlock(reading: Reading, frame: Frame, id: StatementRef): boolean {
    const block: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(id).kind;
    if (!is<Sequence>(block) || !reading.body.statement(id).reachable) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(block.children); i += 1) {
        const child = rowAt(block.children, i);
        const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(child).kind;
        if (is<Declare<Use>>(kind) && reading.body.statement(child).reachable) {
            const local = reading.body.binding(kind.binding);
            if (local.mode.owned() && frame.link.layout.releasing.requiresPlan(local.type)) {
                return true;
            }
        }
    }
    return false;
}

export function writeDeclare(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    const initial: borrow<Use | null> = node.initial;
    if (initial === null) {
        const home = rowAt(frame.storage, node.binding.position);
        const type = home.type;
        if (type !== null && home.field === null) {
            if (frame.body.canSuspend || home.guarded) {
                reserveHome(frame, node.binding);
            } else {
                const name = frame.name(node.binding);
                frame.statement(new Variable(name, type, null));
            }
        }
    } else {
        const arrow = frame.arrow(node.binding);
        if (arrow !== null) {
            declareArrow(reading, frame, node, initial, arrow);
            if (!samePoint(initial.handoff, node.complete)) {
                complete(reading, frame, initial.handoff);
            }
            complete(reading, frame, node.complete);
            return;
        }
        const source = writeExpression(reading, frame, initial.expression, initial);
        if (source === null) {
            return;
        }
        const value = initialValue(reading, frame, node.binding, initial, source);
        if (value !== null) {
            const input = deliveredType(reading, initial);
            const target = reading.body.binding(node.binding);
            const loan = !target.mode.owned() && !target.mode.mutable();
            if (
                !loan ||
                deliveredRead(reading, frame, initial) ||
                !wholeLocal(reading, frame, node.binding, input, value)
            ) {
                const operand = loan ? readInput(reading, frame, initial, value) : value;
                const given = typedInput(
                    frame,
                    input,
                    new InputType(target.type, target.declared),
                    target.mode.owned(),
                    operand,
                );
                settle(reading, frame, node.binding, given);
            }
        }
        if (!samePoint(initial.handoff, node.complete)) {
            complete(reading, frame, initial.handoff);
        }
    }
    complete(reading, frame, node.complete);
}

export function writeEvaluate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    const value = writeUse(reading, frame, node.value);
    const saved = node.value.save;
    // A literal has no effect, so it is no statement.
    const literal = is<Literal>(reading.body.expression(node.value.expression).kind);
    if (
        value !== null &&
        !literal &&
        (saved === null ||
            !rowAt(frame.storage, saved.position).explicitEnd ||
            rowAt(frame.storage, saved.position).type === null)
    ) {
        frame.statement(new Discard(value, false));
    }
    complete(reading, frame, node.value.handoff);
    const type = reading.body.expression(node.value.expression).type;
    if (reading.program.types.kind(type).same(kindNever) && frame.passes()) {
        // The Mojo type of a native function or of an awaited result does not say that it never returns.
        frame.unreached();
    }
}

export function writeOffer(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    const value = required(reading, frame, node.value);
    const target = reading.program.types.argument(reading.body.signature.result.type, 0);
    const start = frame.written();
    const given = typedInput(frame, deliveredType(reading, node.value), new InputType(target, null), true, value);
    complete(reading, frame, node.transfer);
    const named = frame.answered(start, given);
    const moves = !named.same(given) && !still(reading.program, target);
    const item = moves ? take(frame.link.tree, named) : named;
    offer(reading, frame, node.waiting, item);
}
