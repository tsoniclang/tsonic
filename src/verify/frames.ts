import type { Block } from "../core/block.js";
import type { Loop, Protect, Scope } from "../core/control.js";
import type { OperationId } from "../core/operation.js";
import { after as afterwards, type Cursor, enterStep, loopBody, type LoopNext, type LoopPart } from "../core/walk.js";
import type { Facts } from "../flow/facts.js";
import { type Merge, Paths } from "../flow/paths.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import type { Recording } from "./recording.js";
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
        this.joined = new Paths<K, V>(mark);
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
        this.head = new Paths<K, V>(mark);
        this.step = new Paths<K, V>(mark);
        this.after = new Paths<K, V>(mark);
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
        this.step = new Paths<K, V>(this.head.mark);
        this.after = new Paths<K, V>(this.head.mark);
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
    waiting: Waiting<K, V>;
    // The group whose walk through the finalizer is open. After the last group comes the walk for all of them together.
    group: uint32;
    joined: Paths<K, V>;

    constructor(place: Position, protect: Protect, mark: uint32, waits: uint32, purpose: Purpose) {
        this.operation = place.operation;
        this.next = place.next;
        this.protect = protect;
        this.mark = mark;
        this.waits = waits;
        this.purpose = purpose;
        this.part = guardBody;
        this.handler = new Paths<K, V>(mark);
        this.after = new Paths<K, V>(mark);
        this.waiting = new Waiting<K, V>();
        this.group = 0;
        this.joined = new Paths<K, V>(mark);
    }

    // Whether whatever leaves the open walk through the finalizer leaves a body that is being closed.
    closes(): boolean {
        if (!this.part.same(guardFinalizer)) return false;
        return this.together() ? this.waiting.closing : this.waiting.at(this.waiting.last(this.group)).departing.closing;
    }

    // Whether an edge ends here instead of going further out. `failing` is true if a handler can get its error.
    holds(failing: boolean): boolean {
        if (this.part.same(guardFinalizer)) return false;
        return this.protect.finalizer !== null || this.handles(failing);
    }

    handles(failing: boolean): boolean {
        return failing && this.part.same(guardBody) && this.protect.handler !== null;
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
