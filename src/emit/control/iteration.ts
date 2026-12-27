import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import { Advance, Element, Entry, Produce, Scalar } from "@core/operations/control";
import type { Routine } from "../../tree/routine.js";
import { BeginScan, IfEnded, Scan } from "../../tree/statement.js";

// Execute once per activation, before the label targeted by the next round.
export function begin(code: Verified, loop: OperationId, routine: mut<Routine>): void {
    const id = code.request(loop);
    if (id === null) return;
    const op = code.body.row(id).operation;
    if (!is<Advance>(op)) throw new Error("Expected Advance");
    if (!is<Produce>(op.item)) routine.statements.add(new BeginScan(op.source.position, is<Element>(op.item)));
}

// A producer instead transfers its cursor to the pending request in suspend.
export function scan(source: uint32, item: Element | Entry | Scalar, routine: mut<Routine>): void {
    const result = is<Scalar>(item) ? item.value : item.at;
    const method = is<Scalar>(item) ? "TryNextScalar" : is<Entry>(item) ? "TryNextLive" : null;
    routine.statements.add(new Scan(source, result.position, method));
    routine.statements.add(new IfEnded(result.position, null, false));
}
