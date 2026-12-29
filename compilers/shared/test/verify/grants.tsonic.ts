import { IdList } from "../../src/base/identity/list.js";
import { PairIndex } from "../../src/base/identity/pair-index.js";
import { Edge, wayCompleted } from "../../src/core/bodies/edge.js";
import { Limits } from "../../src/verify/places/limits.js";
import {
    beforeOperation,
    completedRoute,
    noRoute,
    Points,
    resuming,
    yesRoute,
} from "../../src/verify/state/recording.js";
import { Id } from "../../src/base/identity/id.js";
import type { OperationRow } from "../../src/core/operations/operation.js";
import type { InstanceKey } from "../../src/core/storage/key.js";
import { Facts, neverFails, type Verified } from "../../src/core/bodies/verified.js";
import { Start } from "../../src/core/bodies/release.js";
import { type borrow, Error, type uint32 } from "../../src/platform/core.js";
import type { Program } from "../../src/program/rows/program.js";

// Count only connected links. Three independent supports do not form a chain.
export function depth(program: Program): uint32 {
    const code: borrow<Verified> = program.instance(new Id<InstanceKey>(0)).code;
    let best: uint32 = 0;
    for (let n: uint32 = 0; n < code.body.rows.operations.count(); n += 1) {
        const uses = code.uses(new Id<OperationRow>(n));
        for (let i: uint32 = 0; i < uses.count; i += 1) {
            const held = code.use(code.at(uses, i)).support;
            for (let j: uint32 = 0; j < held.count; j += 1) {
                let link = code.support(code.at(held, j));
                let count: uint32 = 1;
                while (link.needsParent) {
                    const parent = link.parent;
                    if (parent === null || count > code.supportCount()) {
                        throw new Error("Invalid required parent");
                    }
                    count += 1;
                    link = code.support(parent);
                }
                if (count > best) {
                    best = count;
                }
            }
        }
    }
    return best;
}

// One arm ends after the common read. The other reads again in a
// finalizer whose other resume belongs to a different caller.
export function lastReads(): boolean {
    let limits = new Limits();
    let points = new Points(true);
    let facts = new Facts(neverFails);
    const grant = new Id<OperationRow>(0);
    const root = points.point(0, beforeOperation, 0);
    const first = points.point(1, beforeOperation, 0);
    const early = points.point(2, beforeOperation, 0);
    const call = points.point(3, beforeOperation, 0);
    const body = points.point(4, beforeOperation, 1);
    const back = points.point(5, resuming, 0);
    const other = points.point(6, resuming, 0);
    const unmatched = points.point(9, resuming, 0);
    const late = points.point(7, beforeOperation, 0);
    const end = points.point(8, beforeOperation, 0);
    points.edge(root, first, completedRoute, null);
    points.edge(first, early, noRoute, null);
    points.edge(first, call, yesRoute, null);
    points.edge(call, body, completedRoute, call);
    points.edge(body, back, completedRoute, call);
    points.edge(body, other, completedRoute, early);
    points.edge(body, unmatched, completedRoute, early);
    points.edge(back, late, completedRoute, null);
    points.edge(late, end, completedRoute, null);
    points.edge(early, end, completedRoute, null);
    points.edge(other, end, completedRoute, null);
    for (let i: uint32 = 0; i < 4; i += 1) {
        const site = i === 0 ? first : i === 1 ? late : i === 2 ? other : body;
        const edge = new Edge(new Id<OperationRow>(site), wayCompleted);
        limits.start(site, facts.starts.add(new Start(edge, null, null)));
        limits.use(grant, site);
    }
    let ids = new IdList<Start>();
    let seen = new PairIndex();
    limits.find(points, facts, grant, root).append(ids, seen);
    return ids.count() === 2 && seen.lookup(0, 0) !== null && seen.lookup(1, 0) !== null;
}

// Both resume edges point to the same location. Only the second belongs
// to our call. After every query the same scratch space is reused.
export function sharedReturn(): boolean {
    let limits = new Limits();
    let points = new Points(true);
    let facts = new Facts(neverFails);
    const grant = new Id<OperationRow>(0);
    const root = points.point(0, beforeOperation, 0);
    const wrong = points.point(1, beforeOperation, 0);
    const call = points.point(2, beforeOperation, 0);
    const body = points.point(3, beforeOperation, 1);
    const back = points.point(4, resuming, 0);
    const late = points.point(5, beforeOperation, 0);
    points.edge(root, call, completedRoute, null);
    points.edge(call, body, completedRoute, call);
    points.edge(body, back, completedRoute, wrong);
    points.edge(body, back, completedRoute, call);
    points.edge(back, late, completedRoute, null);
    const edge = new Edge(new Id<OperationRow>(late), wayCompleted);
    limits.start(late, facts.starts.add(new Start(edge, null, null)));
    limits.use(grant, late);
    for (let i: uint32 = 0; i < 4; i += 1) {
        let ids = new IdList<Start>();
        let seen = new PairIndex();
        const at = i % 2 === 0 ? root : late;
        limits.find(points, facts, grant, at).append(ids, seen);
        if (at === late && ids.count() !== 0) {
            return false;
        }
        if (at === root && (ids.count() !== 1 || ids.at(0).position !== 0)) {
            return false;
        }
    }
    return true;
}
