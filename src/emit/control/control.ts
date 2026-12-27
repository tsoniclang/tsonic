import type { ActionId } from "@core/bodies/release";
import { Edge, type EdgeWay, wayClosed } from "@core/bodies/edge";
import { type Context, Empty, EnterBody, FailedEnd, Possible, Replace, type StartId, Start, Suspend } from "@core/bodies/ways";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";
import type { ScopeId } from "@core/storage/marks";
import { Error, is, move, type uint32 } from "@platform/core";
import { IdList } from "@base/identity/list";

// Keep the original ids. In particular an empty block has an occurrence id,
// even if the operation run is identical to another empty block.
export function starts(code: Verified, op: OperationId, way: EdgeWay | null): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.starts(op);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const site = code.start(id).site;
        if (way === null ? !is<Suspend>(site) : !is<Edge>(site) || !site.way.same(way)) continue;
        if (is<Possible>(code.answer(id))) ids.append(id);
    }
    return move(ids);
}

// Replace has a separate route even for a first store. Only its Install
// consumes the held input. An impossible context has no occupancy.
export function replacements(code: Verified, op: OperationId): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.starts(op);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        if (is<Replace>(code.start(id).site) && is<Possible>(code.answer(id))) ids.append(id);
    }
    if (ids.count() === 0) throw new Error("Missing checked Replace");
    return move(ids);
}

export function boundary(code: Verified, scope: ScopeId, block: uint32 | null): IdList<Start> {
    let ids = new IdList<Start>();
    const run = code.boundaries(scope);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const site = code.start(id).site;
        if (block === null ? !is<EnterBody>(site) : !is<Empty>(site) || site.block.position !== block) continue;
        if (is<Possible>(code.answer(id))) ids.append(id);
    }
    return move(ids);
}

export function failedEnd(code: Verified, action: ActionId, context: Start | Context): StartId {
    const edge = is<Start>(context) ? context.site : null;
    const waiting = is<Start>(context) ? context.waiting : context.waiting;
    const closing = is<Start>(context) ? context.closing : context.closing;
    const run = code.boundaries(code.action(action).scope);
    for (let i: uint32 = 0; i < run.count; i += 1) {
        const id = code.at(run, i);
        const start = code.start(id);
        const site = start.site;
        if (!is<FailedEnd>(site) || !site.action.same(action)) continue;
        const w = start.waiting;
        let c = start.closing;
        if (waiting === null ? w !== null : w === null || !waiting.same(w)) continue;
        // The closed edge enters a new extent before it ends outstanding
        // work. FailedEnd names that active extent, including on a later end.
        if (is<Edge>(edge) && edge.way.same(wayClosed)) {
            if (c === null) continue;
            const active = code.closing(c);
            if (!active.point.same(edge.operation)) continue;
            c = active.outer;
        }
        if (closing === null ? c !== null : c === null || !closing.same(c)) continue;
        return id;
    }
    throw new Error("Missing checked FailedEnd context");
}
