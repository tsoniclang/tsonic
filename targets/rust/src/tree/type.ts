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
    executor: string | null;
    readonly plain: boolean;
    readonly typed: boolean;
    readonly pointer: boolean;
    readonly once: boolean;
    readonly job: boolean;
    readonly exclusive: boolean;
    readonly bound: boolean;
    readonly sent: boolean;
    readonly sync: boolean;
    readonly consumes: boolean;
    constructor(plain: boolean, form: string, bound: boolean, sent: boolean, sync: boolean) {
        this.executor = null;
        this.sync = sync;
        this.consumes = form === "consuming";
        this.sent = sent;
        this.bound = bound;
        this.pointer = form === "pointer";
        this.once = form === "once";
        this.exclusive = form === "exclusive-job";
        this.job = form === "job" || this.exclusive;
        this.plain = plain;
        this.typed = form !== "handle";
    }
}

export class Type implements ImplicitlyCopyable {
    readonly name: string;

    readonly inner: Id<Type> | null;

    readonly extent: uint32 | null;

    readonly second: Id<Type> | null;

    constructor(name: string, inner: Id<Type> | null, extent: uint32 | null, second: Id<Type> | null) {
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

export class WorkerCall implements ImplicitlyCopyable {
    readonly plain: boolean;
    readonly result: uint32;

    constructor(plain: boolean, result: uint32) {
        this.plain = plain;
        this.result = result;
    }
}
