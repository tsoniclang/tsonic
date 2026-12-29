/** [lld]
 * Owns: The open scopes, choices, loops and protected regions of a walk
 * Excludes: Going along control
 */

import { design } from "../../design.js";
import type { Block } from "../../core/storage/block.js";
import type { Body } from "../../core/bodies/body.js";
import { type Loop, type Protect, Scope } from "../../core/operations/control.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type Cursor, type LoopNext, type LoopPart } from "../../core/bodies/walk.js";
import type { Facts } from "../../flow/facts.js";
import { Delta } from "../../flow/deltas.js";
import { type Merge, Paths } from "../../flow/paths.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Recording } from "../state/recording.js";
import type { Arrival, Wait } from "./waiting.js";

export class Position implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly next: Cursor;

    readonly context: uint32;

    constructor(operation: OperationId, next: Cursor, context: uint32) {
        design();
    }
}

export class ScopeFrame implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly scope: Scope;

    constructor(operation: OperationId, next: Cursor, scope: Scope) {
        design();
    }
}

export class ChooseFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    other: Block | null;
    joined: Paths<K, V>;

    readonly source: uint32;

    constructor(operation: OperationId, next: Cursor, other: Block | null, mark: uint32, source: uint32) {
        design();
    }
}

export class LoopFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly loop: Loop;
    part: LoopPart;
    head: Paths<K, V>;
    step: Paths<K, V>;
    after: Paths<K, V>;
    again: boolean;
    readonly recorded: uint32;
    readonly waits: uint32;

    readonly context: uint32;

    constructor(place: Position, loop: Loop, mark: uint32, recorded: uint32, waits: uint32) {
        design();
    }

    cost(to: LoopNext, facts: Facts<K, V>): uint32 {
        design();
    }

    arrive<R extends Merge<K, V>>(this: mut<LoopFrame<K, V>>, to: LoopNext, facts: Facts<K, V>, rule: mut<R>): void {
        design();
    }

    restart(this: mut<LoopFrame<K, V>>): void {
        design();
    }
}

export class Purpose implements ImplicitlyCopyable {
    readonly recording: Recording;
    readonly visit: uint32;

    constructor(recording: Recording, visit: uint32) {
        design();
    }
}

class GuardPart implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: GuardPart): boolean {
        design();
    }
}

export const guardBody = new GuardPart("body");
export const guardHandler = new GuardPart("handler");
export const guardFinalizer = new GuardPart("finalizer");

export class Entry implements ImplicitlyCopyable {
    readonly inner: uint32;
    readonly mark: uint32;
    readonly waits: uint32;

    constructor(inner: uint32, mark: uint32, waits: uint32) {
        design();
    }
}

export class GuardFrame<K, V> {
    readonly operation: OperationId;
    readonly next: Cursor;
    readonly protect: Protect;
    readonly mark: uint32;
    readonly waits: uint32;
    readonly purpose: Purpose;
    part: GuardPart;
    handler: Paths<K, V>;
    after: Paths<K, V>;
    waiting: List<Arrival>;
    states: List<Delta<K, V>>;
    group: uint32;

    readonly context: uint32;

    constructor(place: Position, protect: Protect, entry: Entry, purpose: Purpose) {
        design();
    }

    current(): Wait {
        design();
    }

    closes(): boolean {
        design();
    }

    holds(failing: boolean): boolean {
        design();
    }

    handles(failing: boolean): boolean {
        design();
    }

    inside(body: Body): ScopeId {
        design();
    }

    whole(facts: Facts<K, V>): uint32 {
        design();
    }

    since(facts: Facts<K, V>): uint32 | null {
        design();
    }

    again(this: mut<GuardFrame<K, V>>, facts: Facts<K, V>): boolean {
        design();
    }

    keep(this: mut<GuardFrame<K, V>>, facts: Facts<K, V>): void {
        design();
    }

    more(): boolean {
        design();
    }
}

export type Frame<K, V> = ScopeFrame | ChooseFrame<K, V> | LoopFrame<K, V> | GuardFrame<K, V>;
