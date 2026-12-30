import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class Arity implements ImplicitlyCopyable {
    readonly accepted: uint32;
    readonly forwarded: uint32;

    constructor(count: uint32, receives: boolean, forwards: boolean) {
        this.accepted = receives ? count + 1 : count;
        this.forwarded = forwards ? count + 1 : count;
    }
}

export class ArrowForm implements ImplicitlyCopyable {
    group: uint32 | null;
    recursive: boolean;
    mixed: boolean;
    independent: boolean;
    executor: string | null;
    readonly plain: boolean;
    borrowed: boolean;
    readonly pointer: boolean;
    readonly once: boolean;
    readonly job: boolean;
    exclusive: boolean;
    bound: boolean;
    readonly sent: boolean;
    readonly sync: boolean;
    readonly consumes: boolean;
    constructor(plain: boolean, form: string, bound: boolean, sent: boolean, sync: boolean) {
        this.executor = null;
        this.sync = sync;
        this.consumes = form === "consuming";
        this.group = null;
        this.recursive = false;
        this.mixed = false;
        this.independent = false;
        this.sent = sent;
        this.bound = bound;
        this.pointer = form === "pointer";
        this.once = form === "once";
        this.exclusive = form === "exclusive-job";
        this.job = form === "job" || this.exclusive;
        this.plain = plain;
        this.borrowed = false;
    }
}

export class Type implements ImplicitlyCopyable {
    // Lifetime argument on a named record or variant, and the input/result
    // relation of this occurrence. Cached value rows never acquire a binding.
    lifetime: boolean;
    bound: boolean;
    // Which part of a reference the relation ties: its address, its content or both.
    address: boolean;
    content: boolean;
    // The content has a lifetime of its own, apart from the one of the address.
    separate: boolean;
    readonly name: string;

    readonly inner: Id<Type> | null;

    readonly extent: uint32 | null;

    readonly second: Id<Type> | null;

    constructor(name: string, inner: Id<Type> | null, extent: uint32 | null, second: Id<Type> | null) {
        this.lifetime = false;
        this.address = true;
        this.content = true;
        this.separate = false;
        this.bound = false;
        this.second = second;
        this.extent = extent;
        this.inner = inner;
        this.name = name;
    }
}

export class Parameter implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly type: Type;

    constructor(name: Id<Binding>, type: Type) {
        this.name = name;
        this.type = type;
    }
}
