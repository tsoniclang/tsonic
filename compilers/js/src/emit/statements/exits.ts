import { exhaustionWork } from "./iteration.js";
import { Loop, Traversal, ReturnValue, type ThrowValue } from "@core/bodies/statements";
import type { Use, Suspension, ItemDelivery } from "@program/targets/control/events";
import { signalLeft as left, Task, ConstructorBody } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { BindingRef, Point, StatementRef } from "@core/bodies/structure";
import { is, type mut, type uint32 } from "@platform/core";
import { Label } from "../../tree/binding.js";
import { Break, Continue, Raise, Return } from "../../tree/statement.js";
import { complete, quiet, writeSignal } from "../cleanup/entries.js";
import { checkResults, payload as exitPayload } from "../cleanup/groups.js";
import { eventAt } from "../frame/events.js";
import { storeSlot } from "../frame/declarations.js";
import type { Stored } from "../frame/address.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { ExpressionId } from "../frame/expression.js";

export function label(frame: mut<Frame>, id: StatementRef, step: boolean): Id<Label> {
    const known = frame.labels.lookup(id.position, step ? 1 : 0);
    if (known !== null) {
        return new Id<Label>(known);
    }
    const name = frame.link.tree.labels.add(new Label());
    frame.labels.insert(id.position, step ? 1 : 0, name.position);
    return name;
}

export function jump(frame: mut<Frame>, source: Source, id: StatementRef, again: boolean): void {
    if (again) {
        const row = source.body.statement(id);
        if (
            (is<Loop<Use>>(row.kind) && (row.kind.step !== null || row.kind.testAfterBody)) ||
            (is<Traversal<Use, Suspension, ItemDelivery>>(row.kind) && exhaustionWork(frame, source, row.kind))
        ) {
            const step = label(frame, id, true);
            frame.statement(new Break(step));
            return;
        }
    }
    const target = label(frame, id, false);
    frame.statement(again ? new Continue(target) : new Break(target));
}

export function depart(frame: mut<Frame>, source: Source, point: Point): BindingRef | null {
    const event = eventAt(source.body, point);
    if (!event.reachable) {
        return null;
    }
    if (is<Task>(source.body.form)) {
        checkResults(frame, source, event);
    }
    writeSignal(frame, source, event, left, null);
    return exitPayload(event);
}

export function arrive(
    frame: mut<Frame>,
    source: Source,
    node: ReturnValue<Use> | ThrowValue<Use>,
    result: Stored,
    saved: BindingRef | null,
): void {
    frame.enter();
    if (is<ReturnValue<Use>>(node) && node.install !== null) {
        complete(frame, source, node.install);
    }
    const point = is<ReturnValue<Use>>(node) ? node.leave : node.leave;
    const payload = depart(frame, source, point);
    const cleanup = frame.leave();
    let returned = result.value;
    if (cleanup.count() !== 0) {
        if (payload === null) {
            returned = frame.keep(result.value, "result");
        } else {
            if (saved === null || saved.position !== payload.position) {
                storeSlot(frame, source, payload, result, true);
            }
            returned = result.key === null ? frame.homes.value(payload) : frame.homes.base(payload);
        }
        for (let i: uint32 = 0; i < cleanup.count(); i += 1) {
            frame.include(cleanup.at(i));
        }
    }
    if (is<ReturnValue<Use>>(node)) {
        frame.statement(new Return(returned));
    } else {
        frame.statement(new Raise(returned));
    }
}

// The object that every way out of a constructor returns. A native constructor returns `this` itself.
export function constructed(frame: Frame, source: Source): ExpressionId | null {
    const form = source.body.form;
    if (!is<ConstructorBody>(form) || source.layout.classes.maker(source.body.signature.result.type) !== null) {
        return null;
    }
    return frame.homes.value(form.receiver);
}

export function usedLabel(frame: Frame, id: StatementRef, step: boolean): Id<Label> | null {
    const known = frame.labels.lookup(id.position, step ? 1 : 0);
    return known === null ? null : new Id<Label>(known);
}
