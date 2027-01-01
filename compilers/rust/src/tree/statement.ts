import type { Expression, Part, VariantPath } from "./expression.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Run } from "./run.js";
import type { Block } from "./block.js";
import type { Parameter, Type } from "./type.js";
import type { Id } from "@base/identity/id";

export class Declare implements ImplicitlyCopyable {
    authored: boolean;
    readonly variable: Parameter;

    constructor(variable: Parameter) {
        this.authored = false;
        this.variable = variable;
    }
}

export class Hold implements ImplicitlyCopyable {
    authored: boolean;
    annotation: Type | null;
    variant: VariantPath | null;
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        this.authored = false;
        this.annotation = null;
        this.variant = null;
        this.target = target;
        this.value = value;
    }
}

// A part of an arm and the name that lends it. The place selects the part from the union.
export class HeldPart implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly place: Id<Expression>;
    readonly write: boolean;

    constructor(name: Id<Binding>, place: Id<Expression>, write: boolean) {
        this.name = name;
        this.place = place;
        this.write = write;
    }
}

// One match that lends several parts of one arm. Without a part nothing needs it.
export class HeldMatch implements ImplicitlyCopyable {
    readonly parts: Run<HeldPart>;

    constructor(parts: Run<HeldPart>) {
        this.parts = parts;
    }
}

export class HoldArm implements ImplicitlyCopyable {
    readonly match: Id<HeldMatch>;

    constructor(match: Id<HeldMatch>) {
        this.match = match;
    }
}

export class Assign implements ImplicitlyCopyable {
    assembly: boolean;
    authored: boolean;
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        this.authored = false;
        this.assembly = false;
        this.target = target;
        this.value = value;
    }
}

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    annotation: Type | null;
    mustUse: boolean;

    constructor(value: Id<Expression>) {
        this.value = value;
        this.annotation = null;
        this.mustUse = false;
    }
}

export class Return implements ImplicitlyCopyable {
    direct: boolean;
    readonly success: boolean;
    readonly failure: boolean;
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null, success: boolean, failure: boolean) {
        this.direct = false;
        this.success = success;
        this.failure = failure;
        this.value = value;
    }
}

export class MatchArm implements ImplicitlyCopyable {
    readonly keys: Run<Expression>;
    readonly body: Block;

    constructor(keys: Run<Expression>, body: Block) {
        this.keys = keys;
        this.body = body;
    }
}

export class Match implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly arms: Run<MatchArm>;
    readonly other: Block | null;

    constructor(value: Id<Expression>, arms: Run<MatchArm>, other: Block | null) {
        this.value = value;
        this.arms = arms;
        this.other = other;
    }
}

export class Choice implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly body: Block;

    constructor(label: uint32, body: Block) {
        this.label = label;
        this.body = body;
    }
}

export class ConditionTerm implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly taken: boolean;
    payload: CheckedPayload | null;
    uses: uint32;
    constructor(test: Id<Expression>, taken: boolean, payload: CheckedPayload | null) {
        this.test = test;
        this.taken = taken;
        this.payload = payload;
        this.uses = 0;
    }
}

export class ConditionChain implements ImplicitlyCopyable {
    readonly terms: Run<ConditionTerm>;
    readonly taken: boolean;
    constructor(terms: Run<ConditionTerm>, taken: boolean) {
        this.terms = terms;
        this.taken = taken;
    }
}

export class CheckedPayload implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly tag: VariantPath | null;
    readonly name: Id<Binding>;
    readonly byReference: boolean;
    readonly taken: boolean;
    constructor(
        value: Id<Expression>,
        tag: VariantPath | null,
        name: Id<Binding>,
        byReference: boolean,
        taken: boolean,
    ) {
        this.value = value;
        this.tag = tag;
        this.name = name;
        this.byReference = byReference;
        this.taken = taken;
    }
}

export class Branch implements ImplicitlyCopyable {
    guard: boolean;
    present: Run<Binding> | null;
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Id<Expression>, yes: Block, no: Block) {
        this.guard = false;
        this.present = null;
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// One iterator per activation. Its request is inside the round's scope.
export class Traversal implements ImplicitlyCopyable {
    readonly iterator: Id<Expression>;
    readonly item: Id<Binding>;
    readonly index: Id<Binding> | null;
    readonly copy: boolean;
    readonly cursor: Id<Binding> | null;
    constructor(
        iterator: Id<Expression>,
        item: Id<Binding>,
        index: Id<Binding> | null,
        copy: boolean,
        cursor: Id<Binding> | null,
    ) {
        this.iterator = iterator;
        this.item = item;
        this.index = index;
        this.copy = copy;
        this.cursor = cursor;
    }
}
export class LoopHead implements ImplicitlyCopyable {
    name: string | null;
    counter: Id<Binding> | null;
    counterUsed: boolean;
    scopeBeforeStep: boolean;
    readonly prepare: Block;
    readonly test: Id<Expression> | null;
    readonly outer: boolean;
    readonly step: boolean;

    constructor(prepare: Block, test: Id<Expression> | null, outer: boolean, step: boolean) {
        this.name = null;
        this.counter = null;
        this.counterUsed = false;
        this.scopeBeforeStep = false;
        this.prepare = prepare;
        this.test = test;
        this.outer = outer;
        this.step = step;
    }
}

export class Repeat implements ImplicitlyCopyable {
    readonly head: LoopHead;
    readonly traversal: Traversal | null;
    readonly label: uint32;
    readonly body: Block;
    readonly step: Block;

    constructor(label: uint32, body: Block, step: Block, traversal: Traversal | null, head: LoopHead) {
        this.head = head;
        this.traversal = traversal;
        this.label = label;
        this.body = body;
        this.step = step;
    }
}

export class Jump implements ImplicitlyCopyable {
    name: string | null;
    readonly label: uint32;
    readonly target: string;

    constructor(label: uint32, target: owned<string>) {
        this.name = null;
        this.label = label;
        this.target = target;
    }
}

export function localJump(label: uint32, exit: boolean): Jump {
    return exit ? new Jump(label, "break") : new Jump(label, "continue");
}

export function repeatLoop(label: uint32): Jump {
    return new Jump(label, "continue 'outer");
}

export function exitLoop(label: uint32): Jump {
    return new Jump(label, "break 'outer");
}

export function nextIteration(label: uint32): Jump {
    return new Jump(label, "break 'step");
}

export class Store implements ImplicitlyCopyable {
    authored: Id<Binding> | null;
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        this.authored = null;
        this.place = place;
        this.value = value;
    }
}

export class Initialize implements ImplicitlyCopyable {
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
        this.place = place;
        this.value = value;
    }
}

export class Destroy implements ImplicitlyCopyable {
    readonly value: Id<Expression>;

    readonly native: boolean;

    readonly executor: boolean;
    constructor(value: Id<Expression>, native: boolean, executor: boolean) {
        this.executor = executor;
        this.native = native;
        this.value = value;
    }
}

export class Handled implements ImplicitlyCopyable {
    readonly error: Id<Binding>;
    readonly body: Block;
    readonly handler: Block;
    readonly completes: boolean;

    constructor(error: Id<Binding>, body: Block, handler: Block, completes: boolean) {
        this.completes = completes;
        this.error = error;
        this.body = body;
        this.handler = handler;
    }
}

export class Guarded implements ImplicitlyCopyable {
    readonly action: Id<Statement>;
    readonly failed: Block | null;
    readonly completes: boolean;

    constructor(action: Id<Statement>, failed: Block | null, completes: boolean) {
        this.action = action;
        this.failed = failed;
        this.completes = completes;
    }
}

export class Storage implements ImplicitlyCopyable {
    initial: Id<Expression> | null;
    readonly variable: Parameter;
    readonly input: boolean;

    constructor(variable: Parameter, input: boolean) {
        this.initial = null;
        this.variable = variable;
        this.input = input;
    }
}

// Start has no value. A Yield offers one owner and its disposal function.
export class Offer implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly release: uint32;
    readonly closed: Block | null;
    constructor(value: Id<Expression> | null, release: uint32, closed: Block | null) {
        this.value = value;
        this.release = release;
        this.closed = closed;
    }
}

export class NextItem implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly advance: Id<Expression>;
    readonly exhausted: Block;
    constructor(target: Id<Binding>, advance: Id<Expression>, exhausted: Block) {
        this.target = target;
        this.advance = advance;
        this.exhausted = exhausted;
    }
}

export class UnitChain implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly calls: Run<Expression>;
    readonly owner: Id<Expression>;
    readonly executor: boolean;

    constructor(result: Id<Binding>, calls: Run<Expression>, owner: Id<Expression>, executor: boolean) {
        this.result = result;
        this.calls = calls;
        this.owner = owner;
        this.executor = executor;
    }
}

export class CloseResult implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly executor: boolean;
    constructor(value: Id<Expression> | null, executor: boolean) {
        this.value = value;
        this.executor = executor;
    }
}

export class RequestExits implements ImplicitlyCopyable {
    readonly exhausted: Block;
    readonly failed: Block | null;
    readonly closed: Block | null;
    constructor(exhausted: Block, failed: Block | null, closed: Block | null) {
        this.exhausted = exhausted;
        this.failed = failed;
        this.closed = closed;
    }
}

export class Request implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly target: Id<Binding>;
    readonly waits: boolean;
    readonly exits: RequestExits;
    constructor(source: Id<Binding>, target: Id<Binding>, waits: boolean, exits: RequestExits) {
        this.source = source;
        this.target = target;
        this.waits = waits;
        this.exits = exits;
    }
}

export class Delivery implements ImplicitlyCopyable {
    readonly task: Id<Expression>;
    readonly target: Id<Binding> | null;
    readonly failed: Block | null;
    readonly closed: Block | null;

    readonly direct: boolean;
    constructor(
        task: Id<Expression>,
        target: Id<Binding> | null,
        failed: Block | null,
        closed: Block | null,
        direct: boolean,
    ) {
        this.direct = direct;
        this.task = task;
        this.target = target;
        this.failed = failed;
        this.closed = closed;
    }
}

export class Finish implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly failed: boolean;
    readonly closed: boolean;
    constructor(value: Id<Expression> | null, failed: boolean, closed: boolean) {
        this.value = value;
        this.failed = failed;
        this.closed = closed;
    }
}

export class Endings implements ImplicitlyCopyable {
    readonly body: Block;
    readonly failed: Block;

    constructor(body: Block, failed: Block) {
        this.body = body;
        this.failed = failed;
    }
}

export class Remember implements ImplicitlyCopyable {}
export class PassEnd implements ImplicitlyCopyable {}

export class SaveEnd implements ImplicitlyCopyable {
    readonly result: Id<Binding>;

    constructor(result: Id<Binding>) {
        this.result = result;
    }
}

export class ReportEnd implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly failed: Block | null;

    constructor(result: Id<Binding>, failed: Block | null) {
        this.result = result;
        this.failed = failed;
    }
}

export type EndFailure = Remember | PassEnd | SaveEnd | Block | null;

export class End implements ImplicitlyCopyable {
    range: boolean;
    readonly value: Id<Expression> | null;
    readonly failed: EndFailure;

    readonly executor: boolean;
    constructor(value: Id<Expression> | null, failed: EndFailure, executor: boolean) {
        this.range = false;
        this.executor = executor;
        this.value = value;
        this.failed = failed;
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    constructor(value: Id<Expression>) {
        this.value = value;
    }
}

// Save a failed hook or release without skipping subsequent steps.
export class Attempt implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    readonly hook: boolean;

    readonly executor: boolean;
    constructor(value: Id<Expression>, hook: boolean, executor: boolean) {
        this.executor = executor;
        this.value = value;
        this.hook = hook;
    }
}

export class Defer implements ImplicitlyCopyable {
    readonly field: string;
    readonly job: uint32;
    constructor(field: owned<string>, job: uint32) {
        this.field = field;
        this.job = job;
    }
}

export class CatchError implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    constructor(target: Id<Binding>) {
        this.target = target;
    }
}

export class Group implements ImplicitlyCopyable {
    readonly body: Block;
    readonly scoped: boolean;

    constructor(body: Block, scoped: boolean) {
        this.body = body;
        this.scoped = scoped;
    }
}

export class Grow implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly suffix: Id<Expression>;
    readonly borrowed: boolean;
    constructor(target: Id<Expression>, suffix: Id<Expression>, borrowed: boolean) {
        this.target = target;
        this.suffix = suffix;
        this.borrowed = borrowed;
    }
}

export type Statement =
    | IndexGuard
    | PushItem
    | JoinExit
    | JoinBlock
    | Match
    | Choice
    | Grow
    | ReserveList
    | Offer
    | NextItem
    | UnitChain
    | CloseResult
    | Request
    | CatchError
    | Group
    | Installed
    | Delivery
    | ReportEnd
    | Endings
    | End
    | ErrorValue
    | Finish
    | Defer
    | Attempt
    | Cases
    | Decompose
    | Pair
    | Pause
    | Resume
    | CaughtValue
    | AwaitResult
    | Finalized
    | Handled
    | Storage
    | Destroy
    | Guarded
    | Initialize
    | Store
    | Declare
    | Hold
    | HoldArm
    | Assign
    | Evaluate
    | Return
    | Branch
    | Repeat
    | Jump;

// A waiting id is the discriminant of the labelled block's result.
export class Pause implements ImplicitlyCopyable {
    readonly target: uint32;
    readonly number: uint32;
    readonly failure: boolean;
    readonly payload: Id<Binding> | null;
    constructor(target: uint32, number: uint32, failure: boolean, payload: Id<Binding> | null) {
        this.payload = payload;
        this.target = target;
        this.number = number;
        this.failure = failure;
    }
}

export class Resume implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly body: Block;
    readonly error: boolean;
    readonly payload: Id<Binding> | null;
    constructor(number: uint32, body: Block, error: boolean, payload: Id<Binding> | null) {
        this.payload = payload;
        this.number = number;
        this.body = body;
        this.error = error;
    }
}

export class Cases implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly arms: Block;
    constructor(label: uint32, arms: Block) {
        this.label = label;
        this.arms = arms;
    }
}

export class CaughtValue implements ImplicitlyCopyable {
    readonly result: Id<Binding>;
    readonly call: Id<Expression>;
    readonly error: Id<Binding> | null;
    readonly fallback: Id<Expression>;
    constructor(result: Id<Binding>, call: Id<Expression>, error: Id<Binding> | null, fallback: Id<Expression>) {
        this.result = result;
        this.call = call;
        this.error = error;
        this.fallback = fallback;
    }
}

export class AwaitResult implements ImplicitlyCopyable {
    readonly child: Id<Expression>;
    readonly name: Id<Binding>;
    readonly output: Id<Expression>;
    readonly owner: Id<Expression>;
    readonly executor: boolean;
    constructor(
        child: Id<Expression>,
        name: Id<Binding>,
        output: Id<Expression>,
        owner: Id<Expression>,
        executor: boolean,
    ) {
        this.child = child;
        this.name = name;
        this.output = output;
        this.owner = owner;
        this.executor = executor;
    }
}

export class Finalized implements ImplicitlyCopyable {
    forward: boolean;
    readonly label: uint32;
    readonly body: Block;
    readonly finalizer: Block;
    readonly payloads: uint32;
    constructor(label: uint32, body: Block, finalizer: Block, payloads: uint32) {
        this.forward = false;
        this.payloads = payloads;
        this.label = label;
        this.body = body;
        this.finalizer = finalizer;
    }
}

// Destructuring assignment evaluates the call once before filling either place.
export class Pair implements ImplicitlyCopyable {
    readonly first: Id<Binding>;
    readonly second: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(first: Id<Binding>, second: Id<Binding>, value: Id<Expression>) {
        this.first = first;
        this.second = second;
        this.value = value;
    }
}

export class Destination implements ImplicitlyCopyable {
    optional: boolean;
    flatten: boolean;
    readonly field: string;
    readonly gap: uint32;
    readonly target: Id<Binding>;
    readonly next: Id<Expression> | null;
    constructor(gap: uint32, target: Id<Binding>, next: Id<Expression> | null, field: owned<string>) {
        this.optional = false;
        this.flatten = false;
        this.field = field;
        this.next = next;
        this.gap = gap;
        this.target = target;
    }
}

export class Remainder implements ImplicitlyCopyable {
    readonly count: Id<Binding> | null;
    readonly skipped: Id<Binding> | null;
    readonly tail: Id<Binding> | null;
    readonly fixed: boolean;
    readonly gap: uint32;

    constructor(
        count: Id<Binding> | null,
        skipped: Id<Binding> | null,
        tail: Id<Binding> | null,
        fixed: boolean,
        gap: uint32,
    ) {
        this.gap = gap;
        this.count = count;
        this.skipped = skipped;
        this.tail = tail;
        this.fixed = fixed;
    }
}

export class BindingPattern implements ImplicitlyCopyable {
    /** True if the pattern names every part. Another pattern ends with `..`. */
    whole: boolean;
    readonly structure: string | null;
    readonly declare: boolean;

    constructor(structure: owned<string | null>, declare: boolean) {
        this.whole = false;
        this.structure = structure;
        this.declare = declare;
    }
}

export class Decompose implements ImplicitlyCopyable {
    readonly pattern: BindingPattern | null;
    readonly owner: Id<Expression>;
    readonly named: Run<Destination>;
    readonly rest: Remainder | null;
    readonly width: uint32;

    constructor(
        owner: Id<Expression>,
        named: Run<Destination>,
        rest: Remainder | null,
        width: uint32,
        pattern: BindingPattern | null,
    ) {
        this.pattern = pattern;
        this.owner = owner;
        this.named = named;
        this.rest = rest;
        this.width = width;
    }
}

export class Installed implements ImplicitlyCopyable {
    readonly part: Part;
    readonly value: Id<Expression>;
    constructor(part: Part, value: Id<Expression>) {
        this.part = part;
        this.value = value;
    }
}

export class JoinBlock implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly target: Id<Binding> | null;
    readonly body: Block;
    constructor(label: uint32, target: Id<Binding> | null, body: Block) {
        this.label = label;
        this.target = target;
        this.body = body;
    }
}

export class JoinExit implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly value: Id<Expression> | null;
    constructor(label: uint32, value: Id<Expression> | null) {
        this.label = label;
        this.value = value;
    }
}

export class PushItem implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly value: Id<Expression>;
    constructor(target: Id<Expression>, value: Id<Expression>) {
        this.target = target;
        this.value = value;
    }
}

export class IndexGuard implements ImplicitlyCopyable {
    readonly limit: Id<Expression>;
    readonly index: uint32;
    readonly failed: Block;
    constructor(limit: Id<Expression>, index: uint32, failed: Block) {
        this.limit = limit;
        this.index = index;
        this.failed = failed;
    }
}

export class ReserveList implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly source: Id<Expression>;
    readonly additional: uint32;
    constructor(target: Id<Binding>, source: Id<Expression>, additional: uint32) {
        this.target = target;
        this.source = source;
        this.additional = additional;
    }
}
