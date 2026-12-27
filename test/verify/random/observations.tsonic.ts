import { Observations } from "../../../src/flow/facts.js";
import { Matches } from "../../../src/flow/routes.js";
import { type mut, type uint32 } from "../../../src/platform/core.js";

export function observations(): Observations { return new Observations(); }
export function enter(o: mut<Observations>, point: uint32): boolean { return o.enter(point); }
export function observe(o: mut<Observations>, point: uint32, fact: uint32): boolean { return o.observe(point, fact); }
export function together(o: mut<Observations>, point: uint32, left: uint32, right: uint32): boolean {
    return o.together(point, left, right);
}
export function reached(o: Observations, point: uint32): boolean { return o.reached(point); }
export function observed(o: Observations, point: uint32, fact: uint32): boolean { return o.observed(point, fact); }
export function paired(o: Observations, point: uint32, left: uint32, right: uint32): boolean {
    return o.paired(point, left, right);
}
export function singles(o: Observations, point: uint32): uint32 { return o.singleCount(point); }
export function single(o: Observations, point: uint32, index: uint32): uint32 { return o.singleAt(point, index); }
export function pairs(o: Observations, point: uint32): uint32 { return o.pairCount(point); }
export function left(o: Observations, point: uint32, index: uint32): uint32 { return o.leftAt(point, index); }
export function right(o: Observations, point: uint32, index: uint32): uint32 { return o.rightAt(point, index); }

export function matches(): Matches { return new Matches(); }
export function entry(m: mut<Matches>, site: uint32, input: uint32): uint32 { return m.entry(site, input); }
export function call(m: mut<Matches>, key: uint32, caller: uint32): boolean { return m.call(key, caller); }
export function deliver(m: mut<Matches>, key: uint32, exit: uint32, fact: uint32): boolean {
    return m.deliver(key, exit, fact);
}
export function callers(m: Matches, key: uint32): uint32 { return m.callers(key); }
export function answers(m: Matches, key: uint32): uint32 { return m.answers(key); }
export function caller(m: Matches, key: uint32, i: uint32): uint32 { return m.caller(key, i); }
export function destination(m: Matches, key: uint32, i: uint32): uint32 { return m.destination(key, i); }
export function result(m: Matches, key: uint32, i: uint32): uint32 { return m.result(key, i); }

import { Regions } from "../../../src/flow/regions.js";
import { Facts } from "../../../src/flow/facts.js";
import { Id } from "../../../src/base/identity/id.js";
import { type Merge, Paths } from "../../../src/flow/paths.js";
import { changes, seed } from "../../../src/flow/seeds.js";

export function affected(write: uint32, read: uint32, contents: boolean): boolean {
    let r = new Regions();
    const root = r.root(0);
    const shared = r.shared(root, 11);
    r.cover(shared, 0, 0);
    r.cover(shared, 1, 2);
    const first = r.part(root, 0, 0);
    const second = r.part(root, 0, 1);
    const element = r.element(second, 0);
    const any = r.element(second, null);
    const tag = r.field(first, 0);
    const value = r.field(shared, 0);
    const a = write === 0 ? root : write === 1 ? shared : write === 2 ? first : write === 3 ? second : write === 4 ? element : any;
    const b = read === 0 ? root : read === 1 ? shared : read === 2 ? first : read === 3 ? second : read === 4 ? element : read === 5 ? any : read === 6 ? tag : value;
    const found = r.changed(a, contents);
    for (let i: uint32 = 0; i < found.places.count(); i += 1) if (found.places.at(i).same(b)) return true;
    return false;
}

class Place {}
class Held {}
class Every implements Merge<Place, Held> {
    merge(this: mut<Every>, _key: Id<Place>, left: Id<Held> | null, right: Id<Held> | null): Id<Held> | null {
        return left !== null && right !== null ? left : null;
    }
}

// At its first entry the loop takes x if y is occupied. A second arrival with
// y vacant cannot reuse that kill even when x itself has not changed.
export function seeded(keep: boolean): boolean {
    let facts = new Facts<Place, Held>();
    let rule = new Every();
    const x = new Id<Place>(0);
    const y = new Id<Place>(1);
    facts.set(x, new Id<Held>(0));
    facts.set(y, new Id<Held>(1));
    let head = new Paths<Place, Held>(facts.mark());
    head.collect(facts, rule);
    facts.set(x, null);
    head.collect(facts, rule);
    facts.undo(head.mark);
    const learned = changes(head, facts);
    facts.set(y, null);
    if (keep) facts.set(y, new Id<Held>(1));
    seed(learned, facts, rule);
    return facts.get(x) === null;
}

import { noMembers } from "../../../src/base/identity/sets.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Region } from "../../../src/flow/regions.js";
import { Access, by, Entry, granted } from "../../../src/verify/state/entries.js";
import { noSupport, Supports } from "../../../src/verify/state/supports.js";
import { Points } from "../../../src/verify/state/recording.js";
import { empty, full, idle, includes, joined, loose, type StateId, unfinished, whole } from "../../../src/verify/state/state.js";

function alternative(i: uint32): StateId {
    if (i === 0) return empty();
    if (i === 1) return idle();
    if (i === 2) return loose();
    return i === 3 ? full() : unfinished();
}

function visits(a: uint32, b: uint32, c: uint32): StateId {
    return joined(joined(alternative(a), alternative(b)), alternative(c));
}

export function may(a: uint32, b: uint32, c: uint32, k: uint32): boolean {
    return includes(visits(a, b, c), alternative(k));
}

export function mustRead(a: uint32, b: uint32, c: uint32): boolean { return whole(visits(a, b, c)); }

export function grants(reverse: boolean): boolean {
    let supports = new Supports();
    const source = new Id<Region>(0);
    const way = by(noMembers<Region>());
    const access = new Access(true, false, false);
    const first = new Entry(source, access, way, granted(new Id<OperationRow>(0)));
    const second = new Entry(source, access, way, granted(new Id<OperationRow>(1)));
    const a = supports.withEntry(noSupport(), reverse ? second : first);
    const b = supports.withEntry(noSupport(), reverse ? first : second);
    const both = supports.union(a, b);
    if (supports.entryCount(both) !== 2 || !both.same(supports.union(b, a))) return false;
    const one = supports.brokenAt(both, reverse ? 1 : 0, new Id<OperationRow>(2));
    const found = supports.entryAt(one, 0);
    const next = supports.entryAt(one, 1);
    const broken = found.status.cut === null ? next : found;
    const other = found.status.cut === null ? found : next;
    const grant = broken.status.grant;
    const remaining = other.status.grant;
    if (grant === null || remaining === null || grant.position !== 0 || remaining.position !== 1) return false;
    if (broken.status.cut === null || other.status.cut !== null) return false;
    const restored = supports.whole(one);
    const cases = supports.union(one, both);
    return restored.same(both) && supports.entryCount(cases) === 3;
}

export function pointHistory(): boolean {
    let points = new Points();
    const from = points.point(0, 0, 0);
    const to = points.point(0, 1, 0);
    const nested = points.point(0, 1, 1);
    if (to === from || nested === to) return false;
    const a = points.edge(from, to, 0, 0);
    const b = points.edge(from, to, 0, 1);
    const c = points.edge(from, to, 0, null);
    if (points.edge(from, to, 0, 0) !== a || points.incoming(to) !== 3 || points.incoming(nested) !== 0) return false;
    const first = points.mate(a);
    const second = points.mate(b);
    if (points.mate(c) !== null || first === null || second === null || first !== 0 || second !== 1) return false;
    return points.predecessor(to, 0) === a && points.predecessor(to, 1) === b && points.predecessor(to, 2) === c;
}
