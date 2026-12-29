import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Expression, TaskStart } from "./expression.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { ArrowForm, Type } from "./type.js";
import type { Mark } from "./attribute.js";
import type { Routine } from "./routine.js";

export class Module implements ImplicitlyCopyable {
    readonly name: string;
    readonly path: string;

    constructor(name: string, path: string) {
        this.name = name;
        this.path = path;
    }
}

export class Start implements ImplicitlyCopyable {
    readonly mode: string;
    readonly fails: boolean;
    readonly module: string;
    readonly name: string;

    constructor(module: string, name: string, fails: boolean, mode: string) {
        this.mode = mode;
        this.fails = fails;
        this.module = module;
        this.name = name;
    }
}

export class Gate implements ImplicitlyCopyable {
    readonly contract: boolean;
    readonly site: string | null;
    readonly waits: boolean;
    readonly mode: string;
    readonly release: uint32;
    constructor(site: string | null, waits: boolean, mode: string, release: uint32, contract: boolean) {
        this.contract = contract;
        this.site = site;
        this.waits = waits;
        this.mode = mode;
        this.release = release;
    }
}

export class Boundary implements ImplicitlyCopyable {
    readonly gate: Gate;
    readonly output: Type;
    readonly changes: boolean;
    readonly fails: boolean;

    constructor(output: Type, changes: boolean, fails: boolean, gate: Gate) {
        this.gate = gate;
        this.output = output;
        this.changes = changes;
        this.fails = fails;
    }
}

export class Export implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly alias: string;
    readonly inputs: Run<Type>;
    readonly boundary: Boundary | null;

    constructor(module: string, name: string, alias: string, inputs: Run<Type>, boundary: Boundary | null) {
        this.inputs = inputs;
        this.boundary = boundary;
        this.module = module;
        this.name = name;
        this.alias = alias;
    }
}

export class Descent implements ImplicitlyCopyable {
    readonly field: string;
    readonly children: boolean;
    readonly actions: Block;
    readonly fails: boolean;
    readonly executor: string | null;
    constructor(field: string, children: boolean, actions: Block, fails: boolean, executor: string | null) {
        this.executor = executor;
        this.field = field;
        this.children = children;
        this.actions = actions;
        this.fails = fails;
    }
}

export class NativeDrop implements ImplicitlyCopyable {
    readonly actions: Block;
    constructor(actions: Block) {
        this.actions = actions;
    }
}

export class Cleanup implements ImplicitlyCopyable {
    readonly actions: Block;
    readonly fails: boolean;

    readonly recursive: boolean;
    readonly changes: boolean;
    readonly executor: string | null;
    constructor(actions: Block, fails: boolean, recursive: boolean, changes: boolean, executor: string | null) {
        this.executor = executor;
        this.changes = changes;
        this.recursive = recursive;
        this.actions = actions;
        this.fails = fails;
    }
}

export class CopyForm implements ImplicitlyCopyable {
    readonly allowed: boolean;
    readonly bits: boolean;
    constructor(allowed: boolean, bits: boolean) {
        this.allowed = allowed;
        this.bits = bits;
    }
}

export class StructForm implements ImplicitlyCopyable {
    lifetime: boolean;
    readonly copies: CopyForm;
    readonly identity: boolean;
    readonly access: uint32 | null;
    readonly words: uint32 | null;
    readonly finish: boolean;
    constructor(copies: CopyForm, identity: boolean, access: uint32 | null, finish: boolean, words: uint32 | null) {
        this.lifetime = false;
        this.words = words;
        this.finish = finish;
        this.access = access;
        this.copies = copies;
        this.identity = identity;
    }
}

export class ThreadBound implements ImplicitlyCopyable {
    readonly type: Type;
    readonly send: boolean;
    constructor(type: Type, send: boolean) {
        this.type = type;
        this.send = send;
    }
}

export class StoredField implements ImplicitlyCopyable {
    readonly logical: uint32;
    readonly wrapper: string | null;
    constructor(logical: uint32, wrapper: string | null) {
        this.logical = logical;
        this.wrapper = wrapper;
    }
}

export class Packing implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly cap: uint32;
    readonly outer: uint32;
    readonly direct: boolean;
    constructor(first: uint32, cap: uint32, outer: uint32, direct: boolean) {
        this.first = first;
        this.cap = cap;
        this.outer = outer;
        this.direct = direct;
    }
}

export class Struct implements ImplicitlyCopyable {
    packing: Packing | null;
    send: Run<ThreadBound> | null;
    sync: Run<ThreadBound> | null;
    readonly name: string;
    readonly fields: Run<Type>;
    readonly attributes: Run<Mark> | null;
    readonly form: StructForm;
    readonly release: Cleanup | NativeDrop | Descent | null;

    constructor(
        name: string,
        fields: Run<Type>,
        form: StructForm,
        release: Cleanup | NativeDrop | Descent | null,
        attributes: Run<Mark> | null,
    ) {
        this.packing = null;
        this.send = null;
        this.sync = null;
        this.attributes = attributes;
        this.release = release;
        this.name = name;
        this.fields = fields;
        this.form = form;
    }
}

export class Pattern implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly text: string;
    readonly lines: boolean;
    readonly fold: boolean;
    readonly dotAll: boolean;

    constructor(index: uint32, text: string, lines: boolean, dotAll: boolean, fold: boolean) {
        this.fold = fold;
        this.index = index;
        this.text = text;
        this.lines = lines;
        this.dotAll = dotAll;
    }
}

export class Notice implements ImplicitlyCopyable {
    readonly subject: string;
    readonly text: string;

    constructor(subject: string, text: string) {
        this.subject = subject;
        this.text = text;
    }
}

export class StaticValue implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly type: Type;
    readonly value: Id<Expression>;
    readonly lazy: boolean;
    readonly fixed: boolean;

    constructor(index: uint32, type: Type, value: Id<Expression>, lazy: boolean, fixed: boolean) {
        this.index = index;
        this.type = type;
        this.value = value;
        this.lazy = lazy;
        this.fixed = fixed;
    }
}

export class NativeAlias implements ImplicitlyCopyable {
    scoped: boolean;
    readonly name: string;
    readonly path: string;
    readonly args: Run<Type>;
    constructor(name: string, path: string, args: Run<Type>) {
        this.scoped = false;
        this.name = name;
        this.path = path;
        this.args = args;
    }
}

export class SliceView implements ImplicitlyCopyable {
    readonly trait: Trait;
    readonly slice: Type;
    constructor(trait: Trait, slice: Type) {
        this.trait = trait;
        this.slice = slice;
    }
}

export type Item =
    | SliceView
    | NativeAlias
    | LoanEnum
    | StaticValue
    | Notice
    | Pattern
    | Trait
    | Arrow
    | Enumeration
    | Struct
    | Module
    | Routine
    | Start
    | Export;

export class Variant implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: Type;

    readonly release: boolean;

    readonly fails: boolean;

    readonly recursive: boolean;
    executor: boolean;
    constructor(name: string, type: Type, release: boolean, fails: boolean, recursive: boolean) {
        this.executor = false;
        this.recursive = recursive;
        this.fails = fails;
        this.release = release;
        this.name = name;
        this.type = type;
    }
}

export class LoanEnum implements ImplicitlyCopyable {
    readonly name: string;
    readonly arms: Run<Variant>;

    constructor(name: string, arms: Run<Variant>) {
        this.name = name;
        this.arms = arms;
    }
}

export class Enumeration implements ImplicitlyCopyable {
    readonly name: string;
    readonly arms: Run<Variant>;
    readonly copies: CopyForm;

    readonly releases: boolean;

    readonly fails: boolean;

    executor: string | null;
    constructor(name: string, arms: Run<Variant>, copies: CopyForm, releases: boolean, fails: boolean) {
        this.executor = null;
        this.fails = fails;
        this.releases = releases;
        this.name = name;
        this.arms = arms;
        this.copies = copies;
    }
}

export class Supplier implements ImplicitlyCopyable {
    readonly name: string;
    readonly tag: string;
    readonly form: ArrowForm;
    readonly count: uint32;
    constructor(name: string, tag: string, form: ArrowForm, count: uint32) {
        this.count = count;
        this.name = name;
        this.tag = tag;
        this.form = form;
    }
}

export class Arrow implements ImplicitlyCopyable {
    readonly name: string;
    readonly inputs: Run<Type>;
    readonly result: Type;

    readonly form: ArrowForm;
    readonly suppliers: Run<Supplier>;
    constructor(name: string, inputs: Run<Type>, result: Type, form: ArrowForm, suppliers: Run<Supplier>) {
        this.suppliers = suppliers;
        this.form = form;
        this.name = name;
        this.inputs = inputs;
        this.result = result;
    }
}

export class TraitCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly effect: boolean | TaskStart;
    readonly contract: boolean;

    readonly forwarded: boolean;
    readonly count: uint32;
    constructor(path: string, effect: boolean | TaskStart, contract: boolean, forwarded: boolean, count: uint32) {
        this.count = count;
        this.forwarded = forwarded;
        this.path = path;
        this.effect = effect;
        this.contract = contract;
    }
}

export class TraitMethod implements ImplicitlyCopyable {
    readonly call: TraitCall | null;
    readonly inputs: Run<Type>;
    readonly result: Type;
    readonly receiver: string;

    readonly plain: boolean;
    constructor(call: TraitCall | null, inputs: Run<Type>, result: Type, receiver: string, plain: boolean) {
        this.plain = plain;
        this.call = call;
        this.inputs = inputs;
        this.result = result;
        this.receiver = receiver;
    }
}

export class TraitEnd implements ImplicitlyCopyable {
    readonly releases: boolean;
    readonly fails: boolean;
    readonly walk: boolean;
    readonly visit: boolean;

    readonly executor: string | null;
    forwards: boolean;
    constructor(releases: boolean, fails: boolean, walk: boolean, visit: boolean, executor: string | null) {
        this.forwards = false;
        this.executor = executor;
        this.releases = releases;
        this.fails = fails;
        this.walk = walk;
        this.visit = visit;
    }
}

export class Trait implements ImplicitlyCopyable {
    readonly name: string;
    readonly concrete: Type | null;
    readonly methods: Run<TraitMethod>;
    readonly end: TraitEnd;
    parents: Run<string> | null;

    readonly trusted: boolean;
    send: boolean;
    sync: boolean;
    constructor(name: string, concrete: Type | null, methods: Run<TraitMethod>, end: TraitEnd, trusted: boolean) {
        this.parents = null;
        this.send = false;
        this.sync = false;
        this.trusted = trusted;
        this.name = name;
        this.concrete = concrete;
        this.methods = methods;
        this.end = end;
    }
}

export class PublicName implements ImplicitlyCopyable {
    readonly target: string;
    readonly name: string;
    readonly representation: Type | null;
    constructor(target: string, name: string, representation: Type | null) {
        this.representation = representation;
        this.target = target;
        this.name = name;
    }
}

export class DriverCall implements ImplicitlyCopyable {
    readonly path: string;
    readonly fails: boolean;

    constructor(path: string, fails: boolean) {
        this.path = path;
        this.fails = fails;
    }
}

export class DriverEntries implements ImplicitlyCopyable {
    readonly enter: DriverCall;
    readonly stop: DriverCall;
    readonly port: DriverCall;
    readonly post: DriverCall;
    readonly run: DriverCall;

    constructor(enter: DriverCall, stop: DriverCall, port: DriverCall, post: DriverCall, run: DriverCall) {
        this.enter = enter;
        this.stop = stop;
        this.port = port;
        this.post = post;
        this.run = run;
    }
}

export class Subscription implements ImplicitlyCopyable {
    readonly current: DriverCall;
    readonly subscribe: DriverCall;
    readonly cancel: DriverCall;
    readonly register: string;
    readonly deliver: string;

    constructor(current: DriverCall, subscribe: DriverCall, cancel: DriverCall, register: string, deliver: string) {
        this.current = current;
        this.subscribe = subscribe;
        this.cancel = cancel;
        this.register = register;
        this.deliver = deliver;
    }
}

export class WorkerEntries implements ImplicitlyCopyable {
    readonly current: DriverCall;
    readonly worker: DriverCall;

    constructor(current: DriverCall, worker: DriverCall) {
        this.current = current;
        this.worker = worker;
    }
}

export class Driver implements ImplicitlyCopyable {
    pool: WorkerEntries | null;
    readonly entries: DriverEntries;
    readonly port: string;
    readonly resume: string;
    readonly end: string;
    readonly subscription: Subscription | null;

    constructor(entries: DriverEntries, port: string, resume: string, end: string, subscription: Subscription | null) {
        this.entries = entries;
        this.port = port;
        this.resume = resume;
        this.end = end;
        this.subscription = subscription;
        this.pool = null;
    }
}
