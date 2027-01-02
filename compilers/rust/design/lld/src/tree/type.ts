import type { NumericBits } from "@platform/bits";
import type { Run } from "./run.js";
/** [lld]
 * A qualified associated type has a subject, trait and member spelling.
 * A predicate equating a member context binds the lifetime of that context.
 * Start with no declared lifetime. Only signature lending or the quantifier of an actual predicate declares names. A reference inside a type does not itself declare a lifetime.
 * A closed scalar supplied as a const argument keeps the exact bits for
 * the ordinary literal printer. A direct usize extent uses decimal syntax.
 * Keep a const parameter domain separate from trait bounds. An array extent
 * is either a known size or the declared name of its number parameter.
 * Select the shared method only when the callable has changing captures, the invocation can borrow them and the receiver is shared.
 * A predicate subject carries its static traits and the number of lifetimes quantified locally, including transitive bounds.
 * Owns: Rust value types, interned by closed type per tree.
 * Keep ordered type arguments on an applied type.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Binding } from "./binding.js";
import type { Id } from "@base/identity/id";

export class Arity implements ImplicitlyCopyable {
    readonly accepted: uint32;
    /** [lld] Optional starting position of the scalar copies for this adapter in Tree.inputCopies. */
    copies: uint32 | null;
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

    readMethod(changing: boolean): boolean {
        design();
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
    /** [lld] How many lifetimes the named type has. 0 without a loan. */
    lifetimes: uint32;
    /** [lld] This occurrence names lifetimes. Interned rows never do. */
    bound: boolean;
    /** [lld] This occurrence has a static content lifetime. Its own address still uses the selected loan. */
    permanent: boolean;
    /** [lld] The relation ties the address of the reference. */
    address: boolean;
    /** [lld] The relation ties the content of the reference. */
    content: boolean;
    /** [lld] The name of the address, counted from 1. */
    letter: uint32;
    /** [lld] The one name of the content. */
    inside: uint32;
    /** [lld] Where the content has several names: the first of them in Tree.lifetimes, one for each lifetime of the named type. */
    names: uint32 | null;
    /** [lld] For a result: how many names its function declares. */
    declared: uint32;
    readonly name: string;

    readonly inner: Id<Type> | null;

    readonly extent: uint32 | string | null;

    readonly second: Id<Type> | null;

    constructor(name: owned<string>, inner: Id<Type> | null, extent: uint32 | string | null, second: Id<Type> | null) {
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
