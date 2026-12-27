import { PairIndex } from "../base/identity/pair-index.js";
import type { Id } from "../base/identity/id.js";
import type { IdList } from "../base/identity/list.js";
import { type borrow, Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { type Facts, sameFact } from "./facts.js";
import { type Merge, Paths } from "./paths.js";

// How control leaves a statement.
class Exit implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Exit): boolean { return this.label === other.label; }
}

const exitNext = new Exit("next");
const exitBreak = new Exit("break");
const exitContinue = new Exit("continue");
const exitReturn = new Exit("return");
const exitError = new Exit("error");
const exitClosed = new Exit("closed");

class Route implements ImplicitlyCopyable {
    private readonly exit: Exit;
    // How many loops it passes before the one that takes it.
    private readonly loops: uint32;

    constructor(exit: Exit, loops: uint32) {
        this.exit = exit;
        this.loops = loops;
    }

    same(other: Route): boolean { return this.exit.same(other.exit) && this.loops === other.loops; }

    // Whether it ends or repeats a loop.
    jumps(): boolean { return this.exit.same(exitBreak) || this.exit.same(exitContinue); }

    // The same way behind the next loop. Null if that is the loop.
    beyond(): Route | null { return this.loops === 0 ? null : new Route(this.exit, this.loops - 1); }

    past(loops: uint32): Route { return new Route(this.exit, loops); }
}

export type { Route };

const routeNext = new Route(exitNext, 0);
export const routeBreak = new Route(exitBreak, 0);
export const routeContinue = new Route(exitContinue, 0);
export const routeReturn = new Route(exitReturn, 0);
export const routeError = new Route(exitError, 0);
export const routeClosed = new Route(exitClosed, 0);

export interface Passage<K, V> {
    // The work for one more path.
    admit(this: mut<this>, work: uint32): boolean;
    // The fact of a place that a finalizer has only tested.
    both(this: mut<this>, key: Id<K>, path: Id<V>, end: Id<V>): Id<V>;
}

// True if the joined facts have changed. False also if the work is refused.
export function gather<K, V, R extends Merge<K, V> & Passage<K, V>>(paths: mut<Paths<K, V>>, facts: Facts<K, V>,
    rule: mut<R>): boolean {
    return rule.admit(paths.cost(facts)) && paths.collect(facts, rule);
}

class LoopRoutes<K, V> {
    // Whether control reached the loop.
    readonly entry: boolean;
    breaks: Paths<K, V>;
    continues: Paths<K, V>;

    constructor(entry: boolean, mark: uint32) {
        this.entry = entry;
        this.breaks = new Paths<K, V>(mark);
        this.continues = new Paths<K, V>(mark);
    }
}

// A scope with what it owns.
class ScopeRoutes {
    // It holds something whose release can fail.
    holds: boolean;

    constructor() { this.holds = false; }
}

class Way<K, V> {
    readonly route: Route;
    paths: Paths<K, V>;

    constructor(route: Route, mark: uint32) {
        this.route = route;
        this.paths = new Paths<K, V>(mark);
    }
}

class GuardRoutes<K, V> {
    readonly mark: uint32;
    // The body is open and there is a handler.
    handles: boolean;
    // There is a finalizer and it is not open yet.
    waits: boolean;
    // Where the finalizer starts in the trail of the facts.
    start: uint32 | null;
    caught: Paths<K, V>;
    // One state for each route that has reached the end of the part or waits for the finalizer.
    ways: List<Way<K, V>>;

    constructor(mark: uint32, handles: boolean, waits: boolean) {
        this.mark = mark;
        this.handles = handles;
        this.waits = waits;
        this.start = null;
        this.caught = new Paths<K, V>(mark);
        this.ways = createList<Way<K, V>>();
    }

    collect<R extends Merge<K, V> & Passage<K, V>>(this: mut<GuardRoutes<K, V>>, route: Route, facts: Facts<K, V>,
        rule: mut<R>): void {
        for (let i: uint32 = 0; i < rowCount(this.ways); i += 1) {
            let way = editRow(this.ways, i);
            if (!way.route.same(route)) continue;
            gather<K, V, R>(way.paths, facts, rule);
            return;
        }
        let way = new Way<K, V>(route, this.mark);
        gather<K, V, R>(way.paths, facts, rule);
        appendRow(this.ways, move(way));
    }
}

type Frame<K, V> = LoopRoutes<K, V> | GuardRoutes<K, V> | ScopeRoutes;

// What a finalizer did, to be repeated for each path that waited.
class Ending<K, V> {
    private keys: List<Id<K>>;
    private values: List<Id<V> | null>;
    // The first rows are places that it changed, the others are places that it tested.
    private readonly changed: uint32;

    constructor(facts: Facts<K, V>, start: uint32, written: IdList<K>, from: uint32) {
        let keys = createList<Id<K>>();
        let values = createList<Id<V> | null>();
        for (let i = from; i < written.count(); i += 1) {
            const key = written.at(i);
            appendRow(keys, key);
            appendRow(values, facts.get(key));
        }
        this.changed = rowCount(keys);
        for (let i = start; i < facts.mark(); i += 1) {
            const change = facts.changeAt(i);
            const key = change.key;
            const value = facts.get(key);
            if (sameFact<V>(change.before, value)) continue;
            appendRow(keys, key);
            appendRow(values, value);
        }
        this.keys = move(keys);
        this.values = move(values);
    }

    // False if the work is refused.
    apply<R extends Merge<K, V> & Passage<K, V>>(facts: mut<Facts<K, V>>, rule: mut<R>): boolean {
        if (!rule.admit(rowCount(this.keys))) return false;
        for (let i: uint32 = 0; i < rowCount(this.keys); i += 1) {
            const key: Id<K> = rowAt(this.keys, i);
            const end: Id<V> | null = rowAt(this.values, i);
            const path = facts.get(key);
            if (i < this.changed || path === null) {
                if (i < this.changed || end !== null) facts.set(key, end);
            } else if (end !== null && !path.same(end)) facts.set(key, rule.both(key, path, end));
        }
        return true;
    }
}

// How it was before a walk that is only tried.
export class Detached implements ImplicitlyCopyable {
    readonly active: boolean;
    readonly floor: uint32;

    constructor(active: boolean, floor: uint32) {
        this.active = active;
        this.floor = floor;
    }
}

// The open scopes, loops and protected regions of one walk. Each way out arrives at the innermost one that takes it.
export class Routes<K, V> {
    // Whether control gets here.
    active: boolean;
    private frames: List<Frame<K, V>>;
    private loops: uint32;
    // Nothing arrives at the frames before this one.
    private floor: uint32;

    constructor() {
        this.active = true;
        this.frames = createList<Frame<K, V>>();
        this.loops = 0;
        this.floor = 0;
    }

    // For a walk that is only tried: nothing arrives at the frames that are open now.
    detach(this: mut<Routes<K, V>>): Detached {
        const mark = new Detached(this.active, this.floor);
        this.floor = rowCount(this.frames);
        return mark;
    }

    attach(this: mut<Routes<K, V>>, mark: Detached): void {
        this.active = mark.active;
        this.floor = mark.floor;
    }

    // Keeps every path inside the frames that are opened from now on.
    isolate(this: mut<Routes<K, V>>): void { this.floor = rowCount(this.frames); }
    connect(this: mut<Routes<K, V>>): void { this.floor = 0; }

    looping(): boolean { return this.loops !== 0; }

    go<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, route: Route, facts: Facts<K, V>,
        rule: mut<R>): void {
        const end = rowCount(this.frames);
        if (this.active) this.send<R>(route, end, facts, rule);
    }

    // From the frames before `end`. The release of a scope on the way is a way for an error, with the same facts.
    private send<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, route: Route, end: uint32, facts: Facts<K, V>,
        rule: mut<R>): void {
        const quiet = route.same(routeError) || route.same(routeClosed);
        let way = route;
        for (let at = end; at > this.floor; at -= 1) {
            if (this.holding(at - 1)) {
                if (!quiet) this.send<R>(routeError, at - 1, facts, rule);
                continue;
            }
            let frame: mut<Frame<K, V>> = editRow(this.frames, at - 1);
            if (is<ScopeRoutes>(frame)) continue;
            if (is<LoopRoutes<K, V>>(frame)) {
                if (!way.jumps()) continue;
                const further = way.beyond();
                if (further !== null) {
                    way = further;
                    continue;
                }
                if (way.same(routeBreak)) gather<K, V, R>(frame.breaks, facts, rule);
                else gather<K, V, R>(frame.continues, facts, rule);
                return;
            }
            if (frame.handles && route.same(routeError)) {
                gather<K, V, R>(frame.caught, facts, rule);
                return;
            }
            if (frame.waits) {
                frame.collect<R>(way, facts, rule);
                return;
            }
        }
    }

    private holding(position: uint32): boolean {
        const frame: borrow<Frame<K, V>> = rowAt(this.frames, position);
        return is<ScopeRoutes>(frame) && frame.holds;
    }

    // The number of open frames. The next one gets this position.
    depth(): uint32 { return rowCount(this.frames); }

    openScope(this: mut<Routes<K, V>>): void { appendRow<Frame<K, V>>(this.frames, new ScopeRoutes()); }

    // The innermost scope owns something more. Its release can fail.
    hold(this: mut<Routes<K, V>>): void {
        const last = rowCount(this.frames) - 1;
        this.holdAt(last);
    }

    // The same for the scope at this position.
    holdAt(this: mut<Routes<K, V>>, position: uint32): void {
        let frame: mut<Frame<K, V>> = editRow(this.frames, position);
        if (!is<ScopeRoutes>(frame)) throw new Error("Expected an open scope");
        frame.holds = true;
    }

    closeScope<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: Facts<K, V>, rule: mut<R>): void {
        const frame = popRow(this.frames);
        if (!is<ScopeRoutes>(frame)) throw new Error("Expected an open scope");
        if (frame.holds) this.go<R>(routeError, facts, rule);
    }

    leave<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, route: Route, facts: Facts<K, V>,
        rule: mut<R>): void {
        this.go<R>(route, facts, rule);
        this.active = false;
    }

    openLoop(this: mut<Routes<K, V>>, mark: uint32): void {
        appendRow<Frame<K, V>>(this.frames, new LoopRoutes<K, V>(this.active, mark));
        this.loops += 1;
    }

    // The body has ended. The paths of a `continue` join it.
    step<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
        this.go<R>(routeContinue, facts, rule);
        const frame: borrow<Frame<K, V>> = rowAt(this.frames, rowCount(this.frames) - 1);
        if (!is<LoopRoutes<K, V>>(frame)) throw new Error("Expected an open loop");
        this.active = frame.continues.resume(facts);
    }

    // The next round starts from the entry again. Otherwise control goes on after the loop.
    closeLoop(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, retry: boolean): void {
        const frame = popRow(this.frames);
        if (!is<LoopRoutes<K, V>>(frame)) throw new Error("Expected an open loop");
        this.loops -= 1;
        this.active = retry ? frame.entry : frame.breaks.resume(facts);
    }

    openGuard(this: mut<Routes<K, V>>, mark: uint32, handler: boolean, finalizer: boolean): void {
        appendRow<Frame<K, V>>(this.frames, new GuardRoutes<K, V>(mark, handler, finalizer));
    }

    // The body has ended, and the handler starts. Without an error it starts with the facts of the entry.
    handler<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
        const active = this.active;
        const last = rowCount(this.frames) - 1;
        let frame: mut<Frame<K, V>> = editRow(this.frames, last);
        if (!is<GuardRoutes<K, V>>(frame)) throw new Error("Expected a protected region");
        if (active) frame.collect<R>(routeNext, facts, rule);
        frame.handles = false;
        const reached = frame.caught.resume(facts);
        this.active = reached;
    }

    // The finalizer starts with the join of everything that waits.
    finalizer<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, rule: mut<R>): void {
        const active = this.active;
        const last = rowCount(this.frames) - 1;
        let frame: mut<Frame<K, V>> = editRow(this.frames, last);
        if (!is<GuardRoutes<K, V>>(frame)) throw new Error("Expected a protected region");
        if (active) frame.collect<R>(routeNext, facts, rule);
        frame.waits = false;
        let joined = new Paths<K, V>(frame.mark);
        for (let i: uint32 = 0; i < rowCount(frame.ways); i += 1) {
            const way: borrow<Way<K, V>> = rowAt(frame.ways, i);
            if (way.paths.resume(facts)) gather<K, V, R>(joined, facts, rule);
        }
        const reached = joined.resume(facts);
        frame.start = facts.mark();
        this.active = reached;
    }

    // `written` has the places whose fact a change has removed. Those of the finalizer start at `from`.
    closeGuard<R extends Merge<K, V> & Passage<K, V>>(this: mut<Routes<K, V>>, facts: mut<Facts<K, V>>, rule: mut<R>,
        written: IdList<K>, from: uint32): void {
        const active = this.active;
        let frame = popRow(this.frames);
        if (!is<GuardRoutes<K, V>>(frame)) throw new Error("Expected a protected region");
        const start = frame.start;
        if (active && start === null) frame.collect<R>(routeNext, facts, rule);
        const ending = start === null ? null : new Ending<K, V>(facts, start, written, from);
        let after = new Paths<K, V>(frame.mark);
        for (let i: uint32 = 0; i < rowCount(frame.ways); i += 1) {
            const way: borrow<Way<K, V>> = rowAt(frame.ways, i);
            if (ending !== null && !active) break;
            if (!way.paths.resume(facts)) continue;
            if (ending !== null && !ending.apply<R>(facts, rule)) break;
            this.active = true;
            if (way.route.same(routeNext)) gather<K, V, R>(after, facts, rule);
            else this.go<R>(way.route, facts, rule);
        }
        this.active = after.resume(facts);
    }
}

// Local entry + input, including an input denoting mere reachability. A caller
// owns its outer continuation. Neither the entry nor a result contains a stack.
class Summary {
    callers: PairIndex;
    answers: PairIndex;

    constructor() {
        this.callers = new PairIndex();
        this.answers = new PairIndex();
    }
}

// On a new caller replay the existing answers. On a new answer visit the
// existing callers. This charges each delivery once even on recursive entry.
export class Matches {
    private keys: PairIndex;
    private summaries: List<Summary>;

    constructor() {
        this.keys = new PairIndex();
        this.summaries = createList<Summary>();
    }

    entry(this: mut<Matches>, point: uint32, input: uint32): uint32 {
        const next = rowCount(this.summaries);
        const found = this.keys.insert(point, input, next);
        if (found !== null) return found;
        appendRow(this.summaries, new Summary());
        return next;
    }

    call(this: mut<Matches>, key: uint32, caller: uint32): boolean {
        let summary = editRow(this.summaries, key);
        return summary.callers.insert(caller, 0, 0) === null;
    }

    deliver(this: mut<Matches>, key: uint32, destination: uint32, result: uint32): boolean {
        let summary = editRow(this.summaries, key);
        return summary.answers.insert(destination, result, 0) === null;
    }

    callers(key: uint32): uint32 { return rowAt(this.summaries, key).callers.count(); }
    answers(key: uint32): uint32 { return rowAt(this.summaries, key).answers.count(); }
    caller(key: uint32, index: uint32): uint32 { return rowAt(this.summaries, key).callers.leftAt(index); }
    destination(key: uint32, index: uint32): uint32 { return rowAt(this.summaries, key).answers.leftAt(index); }
    result(key: uint32, index: uint32): uint32 { return rowAt(this.summaries, key).answers.rightAt(index); }
}
