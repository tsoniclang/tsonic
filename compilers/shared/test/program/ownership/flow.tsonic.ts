import { Id } from "../../../src/base/identity/id.js";
import { Facts } from "../../../src/flow/facts.js";
import { type Merge, Paths } from "../../../src/flow/paths.js";
import { type mut, type uint32 } from "../../../src/platform/core.js";

class Local {}
class Ready {}
type Key = Id<Local>;
type Value = Id<Ready>;

class Every implements Merge<Local, Ready> {
    merge(this: mut<Every>, key: Key, left: Value | null, right: Value | null): Value | null {
        if (left === null || right === null) {
            return null;
        }
        return new Id<Ready>(0);
    }
}

class Any implements Merge<Local, Ready> {
    merge(this: mut<Any>, key: Key, left: Value | null, right: Value | null): Value | null {
        if (left !== null || right !== null) {
            return new Id<Ready>(0);
        }
        return null;
    }
}

export function alternatives(): boolean {
    const set = new Id<Ready>(0);
    const x = new Id<Local>(0xffff_ffff);
    const y = new Id<Local>(7);
    let facts = new Facts<Local, Ready>();
    facts.set(x, set);
    const fork = facts.mark();
    let ready = new Paths<Local, Ready>(fork);
    let live = new Paths<Local, Ready>(fork);
    let every = new Every();
    let any = new Any();
    facts.set(x, null);
    ready.collect(facts, every);
    live.collect(facts, any);
    facts.undo(fork);
    if (facts.get(x) === null) {
        return false;
    }
    facts.set(y, set);
    facts.set(y, null);
    facts.set(y, set);
    ready.collect(facts, every);
    live.collect(facts, any);
    if (!ready.resume(facts) || facts.get(x) !== null || facts.get(y) !== null) {
        return false;
    }
    if (!live.resume(facts) || facts.get(x) === null || facts.get(y) === null) {
        return false;
    }
    facts.undo(0);
    return facts.get(x) === null && facts.get(y) === null;
}

export function exits(): boolean {
    const set = new Id<Ready>(0);
    const x = new Id<Local>(0xffff_ffff);
    const y = new Id<Local>(7);
    let facts = new Facts<Local, Ready>();
    const outer = facts.mark();
    let left = new Paths<Local, Ready>(outer);
    let every = new Every();
    facts.set(x, set);
    let inner = new Paths<Local, Ready>(facts.mark());
    facts.set(y, set);
    left.collect(facts, every);
    if (inner.resume(facts) || facts.get(y) !== null || facts.get(x) === null) {
        return false;
    }
    if (!left.resume(facts)) {
        return false;
    }
    return facts.get(x) !== null && facts.get(y) !== null;
}

export function rounds(): uint32 {
    const set = new Id<Ready>(0);
    const x = new Id<Local>(0xffff_ffff);
    const y = new Id<Local>(7);
    let facts = new Facts<Local, Ready>();
    facts.set(x, set);
    let head = new Paths<Local, Ready>(facts.mark());
    let every = new Every();
    head.collect(facts, every);
    let rounds: uint32 = 0;
    while (rounds < 4) {
        head.resume(facts);
        facts.set(x, null);
        facts.set(y, set);
        rounds += 1;
        if (!head.collect(facts, every)) {
            break;
        }
    }
    head.resume(facts);
    if (facts.get(x) !== null || facts.get(y) !== null) {
        return 0;
    }
    return rounds;
}
