import type { NumericBits } from "@platform/bits";
import type { Run } from "./run.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class Arity implements ImplicitlyCopyable {
    readonly accepted: uint32;
    copies: uint32 | null;
    readonly forwarded: uint32;

    constructor(count: uint32, receives: boolean, forwards: boolean) {
        this.copies = null;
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

    readMethod(changing: boolean): boolean {
        return this.exclusive && !this.consumes && !changing;
    }
}

export class Type implements ImplicitlyCopyable {
    qualified: boolean;
    bindsContext: boolean;
    bounds: Run<Type> | null;
    // A closed spelling in this file, never a replacement for the actual arguments.
    application: string | null;
    // The arguments carry the individual read types and their loan names.
    readFields: boolean;
    actuals: Run<Type> | null;
    requirement: string | null;
    constDomain: string | null;
    constant: NumericBits | null;
    // How many lifetimes the named type has.
    lifetimes: uint32;
    // This occurrence names lifetimes. Cached value rows never do.
    bound: boolean;
    permanent: boolean;
    // Which part of a reference the relation ties: its address, its content or both.
    address: boolean;
    content: boolean;
    // The name of the address and the one of the content, counted from 1.
    letter: uint32;
    inside: uint32;
    // Where the content has several names: the first of them in Tree.lifetimes.
    names: uint32 | null;
    // Names declared by a function result or a quantified predicate subject.
    declared: uint32;
    readonly name: string;

    readonly inner: Id<Type> | null;

    readonly extent: uint32 | string | null;

    readonly second: Id<Type> | null;

    constructor(name: owned<string>, inner: Id<Type> | null, extent: uint32 | string | null, second: Id<Type> | null) {
        this.application = null;
        this.qualified = false;
        this.bindsContext = false;
        this.readFields = false;
        this.actuals = null;
        this.bounds = null;
        this.requirement = null;
        this.constDomain = null;
        this.constant = null;
        this.lifetimes = 0;
        this.address = true;
        this.content = true;
        this.letter = 1;
        this.inside = 1;
        this.names = null;
        this.declared = 0;
        this.permanent = false;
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
