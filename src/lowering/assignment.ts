import { Arithmetic } from "../core/compute.js";
import { Origin, roleWritten } from "../core/origin.js";
import { Write } from "../core/transfer.js";
import { is, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import { Declaration, Store, type Update } from "../typing/statements.js";
import { expression } from "./expressions.js";
import type { Frame } from "./frame.js";
import { ownedPassing } from "../types/type-rows.js";
import { read } from "./transfers.js";
import { operand } from "./values.js";

export function assign(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Declaration | Store | Update): void {
    const origin = new Origin(node, roleWritten);
    if (is<Declaration>(action)) {
        frame.declare(action.local, rows.locals.at(action.local));
        const initial = action.initializer;
        if (initial === null) return;
        const value = expression(frame, rows, initial);
        if (value === null) return;
        const place = frame.place(action.local);
        frame.emit(origin, new Write(place, value));
        return;
    }
    if (is<Store>(action)) {
        const place = frame.place(action.local);
        const value = expression(frame, rows, action.value);
        if (value !== null) frame.emit(origin, new Write(place, value));
        return;
    }
    const place = frame.place(action.local);
    const previous = read(frame, action.target, place, ownedPassing);
    const value = expression(frame, rows, action.value);
    if (value === null) return;
    const left = operand(frame, previous);
    const right = operand(frame, value);
    const result = frame.temporary(rows.locals.at(action.local).type);
    frame.emit(origin, new Arithmetic(result, action.operation, left, right));
    frame.emit(origin, new Write(place, result));
}
