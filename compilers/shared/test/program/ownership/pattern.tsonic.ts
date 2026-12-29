import { Destructure, PatternCheck } from "../../../src/core/bodies/statements.js";
import { Acquire, StatementRef } from "../../../src/core/bodies/structure.js";
import { Error, is, type uint32 } from "../../../src/platform/core.js";
import { rowAt, rowCount } from "../../../src/platform/list.js";
import type { Use } from "../../../src/program/targets/control/events.js";
import type { Sample } from "../client.tsonic.js";

// Holes have an acquisition point but no binding. A rest binding owns
// the open suffix and appears once after all fixed positions.
export function acquired(rows: Sample, statement: uint32, at: uint32, delivery: uint32 | null): string | null {
    const body = rows.body();
    const row = body.statement(new StatementRef(body.owner, statement));
    if (!is<Destructure<Use>>(row.kind)) {
        throw new Error("Expected destructuring");
    }
    if (at >= rowCount(row.kind.parts)) {
        throw new Error("Missing pattern part");
    }
    const part = rowAt(row.kind.parts, at);
    const point = part.acquire;
    const node = point.node;
    const end = row.kind.complete.phase;
    const event = rowAt(row.events, point.phase);
    if (!is<StatementRef>(node) || node.position !== statement || !is<Acquire>(event.phase) || point.phase >= end) {
        throw new Error("Pattern acquisition is out of order");
    }
    const binding = part.binding;
    if (delivery === null) {
        if (binding !== null && !part.rest) {
            throw new Error("Missing fixed pattern delivery");
        }
        return binding === null ? null : body.binding(binding).name;
    }
    const test = body.statement(new StatementRef(body.owner, delivery));
    if (!is<PatternCheck<Use>>(test.kind) || test.kind.index !== at || binding === null || part.rest) {
        throw new Error("Wrong pattern check");
    }
    const target = test.kind.delivery;
    if (target === null || target.staged.position !== binding.position || body.binding(binding).name !== null) {
        throw new Error("Wrong staged pattern binding");
    }
    const acquire = target.acquire;
    const owner = acquire.node;
    if (
        !is<StatementRef>(owner) ||
        owner.position !== delivery ||
        test.kind.check.phase >= acquire.phase ||
        !is<Acquire>(rowAt(test.events, acquire.phase).phase)
    ) {
        throw new Error("Delivery must follow its check");
    }
    const local = body.binding(target.binding);
    if (local.declaration === null || local.declaration.position !== statement) {
        throw new Error("Wrong pattern declaration");
    }
    return local.name;
}
