import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Finalizer, Handler, type Protected } from "../../syntax/nodes/statement.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { errorType } from "../branches/errors.js";
import { closeGuard, openFinalizer, openHandler } from "../branches/exits.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { LocalId } from "../rows/locals.js";
import { errorName } from "../statements/failure.js";

// Only departures from the protected statement and its handler wait at
// this finalizer. Departures created inside it replace those still waiting.
export class Guard {
    readonly type: TypeId;
    private readonly site: Span;
    private readonly first: uint32;
    private waiting: uint32 | null;
    error: LocalId | null;

    constructor(context: mut<Context>, rows: TypedRows, node: NodeId, data: Protected) {
        this.type = errorType(context);
        this.site = context.bindings.syntax().span(node);
        this.first = rowCount(rows.ways);
        this.waiting = null;
        this.error = null;
        context.exits.openGuard(context.flow.facts.mark(), data.handler !== null, data.finalizer !== null);
    }

    handler(
        this: mut<Guard>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        reports: mut<Reports>,
    ): NodeId {
        const site = context.bindings.syntax().span(node);
        openHandler(context, site, reports);
        const data = context.bindings.syntax().production(node);
        if (!is<Handler>(data)) {
            throw new Error("Expected a handler");
        }
        const parameter = data.parameter;
        if (parameter !== null) {
            this.error = errorName(context, rows, parameter.of(node), this.type);
        }
        return data.body.of(node);
    }

    finalizer(this: mut<Guard>, context: mut<Context>, rows: TypedRows, node: NodeId, reports: mut<Reports>): NodeId {
        this.waiting = rowCount(rows.ways);
        const site = context.bindings.syntax().span(node);
        openFinalizer(context, site, reports);
        const data = context.bindings.syntax().production(node);
        if (!is<Finalizer>(data)) {
            throw new Error("Expected a finalizer");
        }
        return data.body.of(node);
    }

    close(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        const waiting = this.waiting;
        if (waiting !== null && !context.exits.active) {
            rows.replaceWays(this.first, waiting);
        }
        closeGuard(context, waiting !== null, this.site, reports);
    }
}
