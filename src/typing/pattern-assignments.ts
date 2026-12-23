import { issueBIND01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { PairIndex } from "../base/pair-index.js";
import type { mut, uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import type { Assignment } from "../syntax/statement.js";
import { store } from "./assignment.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { closeScope } from "./exits.js";
import { Given, Naming } from "./pattern-bindings.js";
import { type Facing, writtenPlaces } from "./pattern-steps.js";
import type { Sequence } from "./statements.js";

// `[a, b] = value`. All parts are taken first, and then each place is evaluated and written, from left to right.
export function distribute(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Assignment, reports: mut<Reports>): Sequence | null {
    const site = context.bindings.syntax().span(node);
    const pattern = data.target.of(node);
    let naming = new Naming(rows, writtenPlaces);
    context.exits.openScope();
    naming.declared(context, rows, new Given(pattern, data.value.of(node), null, null), reports);
    let places = new PairIndex();
    for (let position: uint32 = 0; position < rowCount(naming.destinations) && !reports.stopped(); position += 1) {
        const facing: Facing = rowAt(naming.destinations, position);
        const action = store(context, rows, facing.target, facing.value, reports);
        if (action === null) {
            naming.steps.sound = false;
            continue;
        }
        const place = rows.places.stable(action.target);
        const prior = place === null ? null : places.insert(place.position, 0, position);
        if (prior !== null) {
            naming.steps.sound = false;
            const syntax = context.bindings.syntax();
            const first: Facing = rowAt(naming.destinations, prior);
            reports.report(Finding.plain(issueBIND01, syntax.span(facing.target), syntax.span(first.target)));
        }
        naming.steps.add(context, rows, facing.target, action, reports);
    }
    const group = naming.close(context, rows, pattern, reports);
    closeScope(context, site, reports);
    return group;
}
