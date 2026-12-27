import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ActionId, Release } from "@core/bodies/release";
import type { Slot } from "@core/storage/slot";
import type { Call } from "@core/operations/call";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { appendRow } from "@platform/list";
import { frameBody } from "@program/targets/control/frames";
import { runtimeFramecell, runtimeRequestcell, type RuntimeName } from "../../runtime/catalog.js";
import { Assign } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { absent } from "../../tree/literal.js";
import type { Expression } from "../../tree/expression.js";
import { frameType, inputsType, storeType } from "../types/typing.js";
import { type ExpressionId, integer, invoke0, invoke1, reference, typeValue } from "./expression.js";
import { type Frame, Stop } from "./frame.js";
import type { Source } from "./source.js";

// A cell belongs to one call site. The verified containment grant rules
// out a surviving earlier execution and any cycle of embedded frames.
export function giveFrame(frame: mut<Frame>, source: Source, operation: Call, inputs: mut<IdList<Expression>>): void {
    const inside = source.layout.frames.inside(source.body, frame.current);
    const stays = source.holdsInputs(frame.current);
    if (!inside && !stays) return;
    const body = frameBody(source.program, source.layout.bodies, operation);
    if (body === null) {
        if (inside) throw new Error("A contained call must have a known frame");
        return;
    }
    const index = frame.link.names.frames.number(body, frame.link.gpu.host) - 1;
    const pending = frame.link.names.frames.row(index).inputs !== null;
    if (pending && !stays) return;
    if (!pending && !inside) return;
    const traversal = source.layout.frames.traversal(source.body, frame.current, source.running);
    if (pending && inside && (traversal === null || source.needsRequests(traversal))) {
        const request = cellOf(frame, index, false, runtimeRequestcell);
        inputs.append(request);
    } else if (pending) inputs.append(frame.link.tree.expressions.add(absent));
    const cell = cellOf(frame, index, pending, runtimeFramecell);
    inputs.append(cell);
}

function cellType(frame: mut<Frame>, index: uint32, pending: boolean): Id<Type> {
    const body = frame.link.names.frames.row(index).body;
    return pending ? inputsType(frame.link, index) : frameType(frame.link, body);
}

function cellOf(frame: mut<Frame>, index: uint32, pending: boolean, kind: RuntimeName): ExpressionId {
    const form = cellType(frame, index, pending);
    const outside = storeType(frame.link, form, false);
    const make = typeValue(frame.link.tree, outside);
    const empty = invoke0(frame.link.tree, make);
    frame.link.inside = frame.suspends();
    const child = cellType(frame, index, pending);
    const storage = storeType(frame.link, child, false);
    frame.link.inside = false;
    const slot = frame.enclosing("child", storage, empty);
    frame.retainCell(slot);
    const cell = frame.link.runtime(kind);
    const callee = reference(frame.link.tree, cell);
    return invoke1(frame.link.tree, callee, slot);
}

// A release at the callback boundary consumes the producer's close
// result in the caller. Save the action itself, including its FailedEnd.
export function crosses(frame: mut<Frame>, source: Source, step: Release, id: ActionId, failing: boolean): boolean {
    const delivery = frame.delivery;
    if (delivery === null) return false;
    const root = source.place(step.place).root;
    if (!is<Id<Slot>>(root) || !root.same(delivery.owner)) return false;
    const index = integer(frame.link.tree, id.position + 1);
    frame.statement(new Assign(delivery.route, index));
    appendRow(frame.stops, new Stop(id, failing));
    return true;
}
