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
