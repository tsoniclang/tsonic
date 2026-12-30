/** [lld]
 * Owns: Rust value types, interned by closed type per tree.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class Arity implements ImplicitlyCopyable {
    readonly accepted: uint32;
    readonly forwarded: uint32;

    constructor(count: uint32, receives: boolean, forwards: boolean) {
        design();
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
    /** [lld] Native callers may bind an owner only for an exposed incoming callable. */
    bound: boolean;
    readonly sent: boolean;
    readonly sync: boolean;
    readonly consumes: boolean;
    constructor(plain: boolean, form: string, bound: boolean, sent: boolean, sync: boolean) {
        design();
    }
}

export class Type implements ImplicitlyCopyable {
    lifetime: boolean;
    bound: boolean;
    /** [lld] The relation ties the address of the reference. */
    address: boolean;
    /** [lld] The relation ties the content of the reference. */
    content: boolean;
    /** [lld] The content has a lifetime of its own, apart from the one of the address. Printed as 'b. */
    separate: boolean;
    readonly name: string;

    readonly inner: Id<Type> | null;

    readonly extent: uint32 | null;

    readonly second: Id<Type> | null;

    constructor(name: string, inner: Id<Type> | null, extent: uint32 | null, second: Id<Type> | null) {
        design();
    }
}

export class Parameter implements ImplicitlyCopyable {
    readonly name: Id<Binding>;
    readonly type: Type;

    constructor(name: Id<Binding>, type: Type) {
        design();
    }
}
