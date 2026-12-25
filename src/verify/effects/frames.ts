import type { Block } from "../../core/storage/block.js";
import type { Body } from "../../core/bodies/body.js";
import { type Loop, type Protect, Scope } from "../../core/operations/control.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { after as afterwards, type Cursor, enterStep, last, loopBody, type LoopNext, type LoopPart } from "../../core/bodies/walk.js";
import type { Facts } from "../../flow/facts.js";
import { Delta } from "../../flow/deltas.js";
import { type Merge, Paths, pathsOutside } from "../../flow/paths.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Recording } from "../state/recording.js";
import { Waiting } from "./waiting.js";

// An operation with blocks, and where control goes on after it.
export class Position implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly next: Cursor;

    constructor(operation: OperationId, next: Cursor) {
        this.operation = operation;
        this.next = next;
    }
}

// Each frame is an operation whose blocks are being walked, and where control goes on after it.
export class ScopeFrame implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly scope: Scope;

    constructor(operation: OperationId, next: Cursor, scope: Scope) {
        this.operation = operation;
        this.next = next;
        this.scope = scope;
    }
}

export class ChooseFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    // The arm that is still to be walked.
    other: Block | null;
    joined: Paths<K, V>;

    constructor(operation: OperationId, next: Cursor, other: Block | null, mark: uint32) {
        this.operation = operation;
        this.next = next;
        this.other = other;
        this.joined = pathsOutside<K, V>(mark, operation.position);
    }
}

export class LoopFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly loop: Loop;
    part: LoopPart;
    // The start of the body, from the entry and all ways back.
    head: Paths<K, V>;
    step: Paths<K, V>;
    after: Paths<K, V>;
    // A way back has changed the start of the body in this round.
    again: boolean;
    // What the rule had recorded before the first round, and how many edges waited for a finalizer.
    readonly recorded: uint32;
    readonly waits: uint32;

    constructor(place: Position, loop: Loop, mark: uint32, recorded: uint32, waits: uint32) {
        this.operation = place.operation;
        this.next = place.next;
        this.loop = loop;
        this.part = loopBody;
        const outside = place.operation.position;
        this.head = pathsOutside<K, V>(mark, outside);
        this.step = pathsOutside<K, V>(mark, outside);
        this.after = pathsOutside<K, V>(mark, outside);
        this.again = false;
        this.recorded = recorded;
        this.waits = waits;
    }

    cost(to: LoopNext, facts: Facts<K, V>): uint32 {
        if (to.same(enterStep)) return this.step.cost(facts);
        return to.same(afterwards) ? this.after.cost(facts) : this.head.cost(facts);
    }

    // Control arrives from inside the loop.
    arrive<R extends Merge<K, V>>(this: mut<LoopFrame<K, V>>, to: LoopNext, facts: Facts<K, V>, rule: mut<R>): void {
        if (to.same(enterStep)) this.step.collect(facts, rule);
        else if (to.same(afterwards)) this.after.collect(facts, rule);
        else if (this.head.collect(facts, rule)) this.again = true;
    }

    restart(this: mut<LoopFrame<K, V>>): void {
        this.part = loopBody;
        this.step = pathsOutside<K, V>(this.head.mark, this.operation.position);
        this.after = pathsOutside<K, V>(this.head.mark, this.operation.position);
        this.again = false;
    }
}

// What a walk is for when it enters something.
export class Purpose implements ImplicitlyCopyable {
    readonly recording: Recording;
    // Nothing arrives at the frames below this position.
    readonly shadow: uint32;
    // Two visits of a loop can learn from each other only if this number is the same.
    readonly visit: uint32;

    constructor(recording: Recording, shadow: uint32, visit: uint32) {
        this.recording = recording;
        this.shadow = shadow;
        this.visit = visit;
    }
}

class GuardPart implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: GuardPart): boolean { return this.label === other.label; }
}

export const guardBody = new GuardPart("body");
export const guardHandler = new GuardPart("handler");
export const guardFinalizer = new GuardPart("finalizer");

// What held before a protected operation. The keys of its body end before `inner`.
export class Entry implements ImplicitlyCopyable {
    readonly inner: uint32;
    readonly mark: uint32;
    readonly waits: uint32;

    constructor(inner: uint32, mark: uint32, waits: uint32) {
        this.inner = inner;
        this.mark = mark;
        this.waits = waits;
    }
}

export class GuardFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly protect: Protect;
    readonly mark: uint32;
    // How many edges waited before it.
    readonly waits: uint32;
    // Of the walk that has entered it.
    readonly purpose: Purpose;
    part: GuardPart;
    handler: Paths<K, V>;
    after: Paths<K, V>;
    waiting: Waiting;
    // The different states of the edges that wait, and the length of the log at the last one.
    states: List<Delta<K, V>>;
    private seen: uint32;
    // The group whose walk through the finalizer is open. After the last group comes the walk for all of them together.
    group: uint32;
    joined: Paths<K, V>;

    constructor(place: Position, protect: Protect, entry: Entry, purpose: Purpose) {
        this.operation = place.operation;
        this.next = place.next;
        this.protect = protect;
        const mark = entry.mark;
        this.mark = mark;
        this.waits = entry.waits;
        this.purpose = purpose;
        this.part = guardBody;
        this.handler = pathsOutside<K, V>(mark, entry.inner);
        this.after = pathsOutside<K, V>(mark, place.operation.position);
        this.waiting = new Waiting();
        this.states = createList<Delta<K, V>>();
        this.seen = 0;
        this.group = 0;
        this.joined = pathsOutside<K, V>(mark, place.operation.position);
    }

    // Whether whatever leaves the open walk through the finalizer leaves a body that is being closed.
    closes(): boolean {
        if (!this.part.same(guardFinalizer)) return false;
        return this.together() ? this.waiting.closing : this.waiting.at(this.waiting.last(this.group)).departing.closing;
    }

    // Whether that is so only for some of the edges that wait.
    partly(): boolean { return this.together() && this.waiting.going; }

    // Whether an edge ends here instead of going further out. `failing` is true if a handler can get its error.
    holds(failing: boolean): boolean {
        if (this.part.same(guardFinalizer)) return false;
        return this.protect.finalizer !== null || this.handles(failing);
    }

    handles(failing: boolean): boolean {
        return failing && this.part.same(guardBody) && this.protect.handler !== null;
    }

    // The scope of the body or of the handler, where an edge that ends here comes from.
    inside(body: Body): ScopeId {
        const handler = this.protect.handler;
        const operation = last(body, handler === null || this.part.same(guardBody) ? this.protect.body : handler.body);
        const row = operation === null ? null : body.rows.operations.at(operation).operation;
        if (row === null || !is<Scope>(row)) throw new Error("A protected region without a scope");
        return row.mark;
    }

    // How much the state of an edge that waits costs, if all changes in force are looked at.
    whole(facts: Facts<K, V>): uint32 { return facts.mark() - this.mark; }

    // The same if the log since the last such edge can tell that nothing has changed. Null if it is longer.
    since(facts: Facts<K, V>): uint32 | null {
        const length = facts.logged() - this.seen;
        return rowCount(this.states) === 0 || length >= this.whole(facts) ? null : length;
    }

    // Whether the last edge had the state that the facts have now.
    again(this: mut<GuardFrame<K, V>>, facts: Facts<K, V>): boolean {
        const last = rowCount(this.states) - 1;
        if (!rowAt(this.states, last).holds(facts, this.seen)) return false;
        this.seen = facts.logged();
        return true;
    }

    // The state that the facts have now.
    keep(this: mut<GuardFrame<K, V>>, facts: Facts<K, V>): void {
        const state = new Delta<K, V>(facts, this.mark, this.operation.position);
        const count = rowCount(this.states);
        this.seen = facts.logged();
        if (count === 0 || !rowAt(this.states, count - 1).same(state)) appendRow(this.states, move(state));
    }

    // Only one group reaches the finalizer, so one walk gives everything.
    alone(): boolean { return this.waiting.groups() === 1; }

    // Whether the open walk is one for the facts.
    together(): boolean { return this.group === this.waiting.groups(); }

    more(): boolean {
        const groups = this.waiting.groups();
        return this.group < groups || (this.group === groups && groups > 1 && this.purpose.recording.facts);
    }
}

export type Frame<K, V> = ScopeFrame | ChooseFrame<K, V> | LoopFrame<K, V> | GuardFrame<K, V>;
