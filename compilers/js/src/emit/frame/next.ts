import { Edge, wayCompleted } from "@core/bodies/edge";
import { Next, Possible } from "@core/bodies/release";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import { is, type uint32 } from "@platform/core";

// Inlining the consumer or omitting a promise observer needs the same immediate
// successor in every completing context. There must be no intervening action.
export function directNext(code: Verified, operation: OperationId): OperationId | null {
    const starts = code.starts(operation);
    let next: OperationId | null = null;
    for (let position: uint32 = 0; position < starts.count; position += 1) {
        const id = code.at(starts, position);
        const site = code.start(id).site;
        if (!is<Edge>(site) || !site.way.same(wayCompleted)) {
            continue;
        }
        const answer = code.answer(id);
        if (!is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const to = route.to;
        if (route.first !== null || !is<Next>(to)) {
            return null;
        }
        if (next !== null && !next.same(to.operation)) {
            return null;
        }
        next = to.operation;
    }
    return next;
}
