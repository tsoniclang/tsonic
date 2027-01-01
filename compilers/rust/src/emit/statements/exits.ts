import { splitSignal } from "../cleanup/entries.js";
import { kindString } from "@types/domains/domains";
import { PairIndex } from "@base/identity/pair-index";
import { Call } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { BreakLoop, CloseBody, ContinueLoop, ReturnValue, Sequence, ThrowValue } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";
import { Point } from "@core/bodies/structure";
import type { StatementRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { AsyncSequence, SequenceBody, Task, signalLeft } from "@program/targets/control/bodies";
import type { Invocation } from "@program/targets/control/bodies";
import { Path, Raise, Suspension } from "@program/targets/control/events";
import type { ItemDelivery, Outcome, Use } from "@program/targets/control/events";
import { enterCleanup, depart, proceed } from "../cleanup/entries.js";
import { directFinish, finishInterval, continues } from "../cleanup/route.js";
import { discard, bindValue } from "../expressions/places.js";
import { eventAt, outcomesAt, returningReceiver, written } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Builtin, Dispatch, Indirect, Invoke } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { Return } from "../../tree/statement.js";

// The function result can be unit even when distinct owners reach the same
// finalizer. Group only the native return carries registered for this label.
export function payloadCount(frame: mut<Frame>, page: Source, finalizer: StatementRef, first: uint32): uint32 {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(finalizer).kind;
    if (!is<Sequence>(node)) {
        throw new Error("Expected a finalizer sequence");
    }
    const enter = eventAt(page.body, node.enter);
    let kinds = new PairIndex();
    const start = frame.tree.pendingVariants.count();
    for (let i: uint32 = first; i < rowCount(frame.routes); i += 1) {
        const route = rowAt(frame.routes, i);
        const name = route.resume.payload;
        if (route.entry.body.position !== finalizer.position || name === null) {
            continue;
        }
        const waiting = enter.at(route.entry.context);
        const pending = rowAt(waiting.context.waiting, 0).pending;
        const source = pending.payload;
        if (source === null) {
            throw new Error("Expected a pending return value");
        }
        const mode: uint32 = pending.mode.mutable() ? 2 : pending.mode.read() ? 1 : 0;
        const next = kinds.count();
        const key = kinds.insert(page.body.binding(source).type.position, mode, next);
        frame.tree.pendingVariants.insert(finalizer.position, name.position, key === null ? next : key);
    }
    if (kinds.count() === 1) {
        while (frame.tree.pendingVariants.count() > start) {
            frame.tree.pendingVariants.pop();
        }
    }
    return kinds.count();
}

// Whether the native call hands a failure to its caller as a result.
function returnsFailure(native: Expression): boolean {
    if (is<Builtin>(native)) {
        return native.propagate;
    }
    if (is<Invoke>(native)) {
        return native.fails ?? false;
    }
    if (is<Dispatch>(native)) {
        return native.fails ?? false;
    }
    return is<Indirect>(native) && (native.fails ?? false);
}

function returnsCall(frame: Frame, page: Source, id: StatementRef, value: ExpressionId): boolean {
    const native = frame.tree.expressionAt(value);
    if (!returnsFailure(native)) {
        return false;
    }
    if (!page.body.signature.fails || is<SequenceBody | AsyncSequence | Task>(page.body.form)) {
        return false;
    }
    const statement: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<ReturnValue<Use>>(statement)) {
        return false;
    }
    const input: borrow<Use | null> = statement.value;
    if (input === null || input.save !== null) {
        return false;
    }
    const source = page.body.expression(input.expression);
    const call: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.kind;
    if (!is<Call<Use, Invocation>>(call) || !call.target.fails || !source.type.same(page.body.signature.result.type)) {
        return false;
    }
    // The result of a generic operation can hold &String. Its payload
    // coerces to &str in Ok, but the enclosing Result cannot coerce.
    if (page.body.signature.result.mode.read() && page.program.types.kind(source.type).same(kindString)) {
        return false;
    }
    const event = eventAt(page.body, call.invoke);
    const failed: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).failed;
    return is<Path>(failed) && is<Raise>(failed.transfer.pending.reason) && directFinish(page, failed.transfer);
}

export function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    let install: Point | null = null;
    let at: Point;
    if (is<ReturnValue<Use>>(node)) {
        install = node.install;
        at = node.leave;
    } else if (is<ThrowValue<Use>>(node)) {
        at = node.leave;
    } else if (is<BreakLoop>(node)) {
        at = node.leave;
    } else if (is<ContinueLoop>(node)) {
        at = node.leave;
    } else if (is<CloseBody>(node)) {
        at = node.leave;
    } else {
        throw new Error("Missing Rust departure");
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        if (value !== null) {
            discard(frame, value);
        }
        return;
    }
    const answers = outcomesAt(page.body, event, frame.context);
    const exit: borrow<Outcome | null> = answers.left;
    if (!is<Path>(exit)) {
        written(frame, page, event, signalLeft, exit);
        if (value !== null) {
            discard(frame, value);
        }
        return;
    }
    if (install !== null && continues(frame, page, eventAt(page.body, install))) {
        proceed(frame, page, install);
    } else if (install !== null) {
        const payload = exit.transfer.pending.payload;
        if (value !== null && payload !== null && !returningReceiver(page.body, exit.transfer.pending)) {
            bindValue(frame, page, payload, value, false);
            proceed(frame, page, install);
            if (splitSignal(frame, page, event, signalLeft, null)) {
                return;
            }
            written(frame, page, event, signalLeft, exit);
            enterCleanup(frame, page, exit.transfer, null);
            finishInterval(frame, page, exit.transfer, null);
            return;
        }
        proceed(frame, page, install);
    }
    if (splitSignal(frame, page, event, signalLeft, value)) {
        return;
    }
    written(frame, page, event, signalLeft, exit);
    if (value !== null && directFinish(page, exit.transfer) && returnsCall(frame, page, id, value)) {
        let result = new Return(value, false, false);
        result.direct = true;
        frame.statement(result);
        return;
    }
    depart(frame, page, exit.transfer, value, null);
}
