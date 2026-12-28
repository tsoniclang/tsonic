import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class ArrowForm implements ImplicitlyCopyable {
    readonly plain: boolean;
    readonly typed: boolean;
    readonly pointer: boolean;
    readonly once: boolean;
    readonly bound: boolean;
    constructor(plain: boolean, typed: boolean, pointer: boolean, once: boolean, bound: boolean) {
        this.bound = bound;
        this.pointer = pointer;
        this.once = once;
        this.plain = plain;
        this.typed = typed;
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
