import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Run } from "./run.js";
import type { Block } from "./block.js";
import type { Expression, VariantPath } from "./expression.js";
import type { Parameter } from "./type.js";
import type { Id } from "@base/identity/id";

export class Declare implements ImplicitlyCopyable {
    readonly variable: Parameter;

    constructor(variable: Parameter) {
        this.variable = variable;
    }
}

export class Hold implements ImplicitlyCopyable {
    variant: VariantPath | null;
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        this.variant = null;
        this.target = target;
        this.value = value;
    }
}

export class Assign implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly value: Id<Expression>;

    constructor(target: Id<Binding>, value: Id<Expression>) {
        this.target = target;
        this.value = value;
    }
}

export class Evaluate implements ImplicitlyCopyable {
    readonly value: Id<Expression>;
    stops: boolean;

    constructor(value: Id<Expression>) {
        this.value = value;
        this.stops = false;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly success: boolean;
    readonly failure: boolean;
    readonly value: Id<Expression> | null;

    constructor(value: Id<Expression> | null, success: boolean, failure: boolean) {
        this.success = success;
        this.failure = failure;
        this.value = value;
    }
}

export class MatchArm implements ImplicitlyCopyable {
    readonly key: Id<Expression> | VariantPath;
    readonly body: Block;

    constructor(key: Id<Expression> | VariantPath, body: Block) {
        this.key = key;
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

export class Branch implements ImplicitlyCopyable {
    readonly test: Id<Expression>;
    readonly yes: Block;
    readonly no: Block;

    constructor(test: Id<Expression>, yes: Block, no: Block) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

// One iterator per activation. Its request is inside the round's scope.
export class Traversal implements ImplicitlyCopyable {
    readonly request: uint32;
    readonly iterator: Id<Expression>;
    constructor(request: uint32, iterator: Id<Expression>) {
        this.request = request;
        this.iterator = iterator;
    }
}

export class ReadNext implements ImplicitlyCopyable {
    readonly request: uint32;
    readonly target: Id<Binding>;
    readonly item: string;
    readonly exhausted: Block;
    constructor(request: uint32, target: Id<Binding>, item: string, exhausted: Block) {
        this.request = request;
        this.target = target;
        this.item = item;
        this.exhausted = exhausted;
    }
}

export class LoopHead implements ImplicitlyCopyable {
    readonly prepare: Block;
    readonly test: Id<Expression> | null;
    readonly outer: boolean;
    readonly step: boolean;

    constructor(prepare: Block, test: Id<Expression> | null, outer: boolean, step: boolean) {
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
    readonly label: uint32;
    readonly target: string;

    constructor(label: uint32, target: string) {
        this.label = label;
        this.target = target;
    }
}

export function exitChoice(label: uint32): Jump {
    return new Jump(label, "break 'choice");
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
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;

    constructor(place: Id<Expression>, value: Id<Expression>) {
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
    readonly variable: Parameter;
    readonly input: boolean;

    constructor(variable: Parameter, input: boolean) {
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

export const walkRound: uint32 = 1;
export const runningRound: uint32 = 2;
export const forwardRound: uint32 = 3;

export class Request implements ImplicitlyCopyable {
    readonly source: Id<Binding>;
    readonly target: Id<Binding>;
    readonly waits: boolean;
    readonly exits: RequestExits;
    readonly mode: uint32;
    constructor(source: Id<Binding>, target: Id<Binding>, waits: boolean, exits: RequestExits, mode: uint32) {
        this.mode = mode;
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

    readonly immediate: boolean;
    constructor(
        task: Id<Expression>,
        target: Id<Binding> | null,
        failed: Block | null,
        closed: Block | null,
        immediate: boolean,
    ) {
        this.immediate = immediate;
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

export class End implements ImplicitlyCopyable {
    readonly value: Id<Expression> | null;
    readonly failed: Block | null;
    readonly remember: boolean;

    readonly executor: boolean;
    constructor(value: Id<Expression> | null, failed: Block | null, remember: boolean, executor: boolean) {
        this.executor = executor;
        this.value = value;
        this.failed = failed;
        this.remember = remember;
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
    readonly position: uint32;
    readonly method: string;
    constructor(position: uint32, method: string) {
        this.position = position;
        this.method = method;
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
    constructor(body: Block) {
        this.body = body;
    }
}

export class PrefixArm implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly source: uint32;
    constructor(name: Id<Binding>, source: uint32) {
        this.name = name;
        this.source = source;
    }
}

export class Grow implements ImplicitlyCopyable {
    readonly target: Id<Expression>;
    readonly suffix: Id<Expression>;
    readonly active: PrefixArm | null;
    readonly tag: VariantPath | null;
    readonly items: Run<Expression> | null;
    constructor(
        target: Id<Expression>,
        suffix: Id<Expression>,
        active: PrefixArm | null,
        tag: VariantPath | null,
        items: Run<Expression> | null,
    ) {
        this.target = target;
        this.suffix = suffix;
        this.active = active;
        this.tag = tag;
        this.items = items;
    }
}

// A null future reserves the pin. Its maker fills it at the actual call.
// Concrete handles use type inference. Only the maker reserves storage.
export const pinTask: uint32 = 2;
export const pinSequence: uint32 = 3;
export const pinAsyncSequence: uint32 = 4;
export const directSequence: uint32 = 5;
// A running producer takes the inputs directly. The request form either
// stores a local future or owns a sequence with an independent frame.
export const runningLocal: uint32 = 6;
export const runningIndependent: uint32 = 7;
export const immediateTask: uint32 = 8;

export class Depart implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly error: boolean;
    readonly mode: uint32;
    constructor(number: uint32, error: boolean, mode: uint32) {
        this.mode = mode;
        this.number = number;
        this.error = error;
    }
}

export class Visit implements ImplicitlyCopyable {
    readonly loop: Repeat;
    readonly request: Request;
    readonly locals: Block;

    readonly routes: Run<Resume>;

    readonly relay: Offer | null;
    constructor(loop: Repeat, request: Request, locals: Block, routes: Run<Resume>, relay: Offer | null) {
        this.relay = relay;
        this.routes = routes;
        this.loop = loop;
        this.request = request;
        this.locals = locals;
    }
}

export class PinnedFrame implements ImplicitlyCopyable {
    readonly target: Id<Binding>;
    readonly future: Id<Expression> | null;
    readonly release: uint32;

    readonly mode: uint32;
    constructor(target: Id<Binding>, future: Id<Expression> | null, release: uint32, mode: uint32) {
        this.mode = mode;
        this.target = target;
        this.future = future;
        this.release = release;
    }
}

export type Statement =
    | Match
    | Choice
    | Depart
    | Visit
    | PinnedFrame
    | Grow
    | Offer
    | Request
    | CatchError
    | Group
    | Installed
    | FilledObject
    | Delivery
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
    | Finalized
    | Handled
    | Storage
    | Destroy
    | Guarded
    | Initialize
    | Store
    | Declare
    | Hold
    | Assign
    | Evaluate
    | Return
    | Branch
    | Repeat
    | ReadNext
    | Jump;

// A waiting id is the discriminant of the labelled block's result.
export class Pause implements ImplicitlyCopyable {
    readonly target: uint32;
    readonly number: uint32;
    readonly failure: boolean;
    constructor(target: uint32, number: uint32, failure: boolean) {
        this.target = target;
        this.number = number;
        this.failure = failure;
    }
}

export class Resume implements ImplicitlyCopyable {
    readonly number: uint32;
    readonly body: Block;
    readonly error: boolean;
    constructor(number: uint32, body: Block, error: boolean) {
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

export class Finalized implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly body: Block;
    readonly finalizer: Block;
    constructor(label: uint32, body: Block, finalizer: Block) {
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
    readonly field: string;
    readonly gap: uint32;
    readonly target: Id<Binding>;
    readonly next: Id<Expression> | null;
    constructor(gap: uint32, target: Id<Binding>, next: Id<Expression> | null, field: string) {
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
    readonly structure: string | null;
    readonly declare: boolean;

    constructor(structure: string | null, declare: boolean) {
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
    readonly owner: Id<Binding>;
    readonly position: uint32;
    readonly place: Id<Expression>;
    readonly value: Id<Expression>;
    constructor(owner: Id<Binding>, position: uint32, place: Id<Expression>, value: Id<Expression>) {
        this.owner = owner;
        this.position = position;
        this.place = place;
        this.value = value;
    }
}

export class FilledObject implements ImplicitlyCopyable {
    readonly owner: Id<Binding>;
    constructor(owner: Id<Binding>) {
        this.owner = owner;
    }
}
