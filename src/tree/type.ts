import type { ImplicitlyCopyable } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class Type implements ImplicitlyCopyable {
    readonly name: string;

    readonly inner: Id<Type> | null;

    constructor(name: string, inner: Id<Type> | null) {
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
