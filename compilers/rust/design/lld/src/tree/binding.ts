import { type TemporaryRole } from "./choices.js";
/** [lld]
 * Owns: Bindings: a wanted name, or none.
 * Separate the purpose of a synthetic home from its printable word.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { Id } from "@base/identity/id";
import { type owned, type ImplicitlyCopyable, type uint32 } from "@platform/core";

export class LocalName implements ImplicitlyCopyable {
    readonly word: string;
    readonly input: boolean;
    readonly authored: boolean;

    constructor(word: owned<string>, input: boolean, authored: boolean) {
        design();
    }
}

export class Temporary implements ImplicitlyCopyable {
    readonly role: TemporaryRole;
    readonly word: string | null;
    constructor(role: TemporaryRole, word: owned<string | null>) {
        design();
    }
}

export class Binding implements ImplicitlyCopyable {
    /** [lld] The incoming value moves to a local whose carried lifetimes are inferred in the body. */
    rebound: boolean;
    /** [lld] Final spelling is independent of storage, liveness and inlining. */
    spelling: string;
    /** [lld] An initial acquisition still appears before a redirected continuation. */
    redirected: boolean;
    readonly wanted: string | null;
    readonly role: TemporaryRole | null;
    readonly local: LocalName | null;

    readonly parts: Id<Binding> | null;
    readonly manual: boolean;

    readonly capture: Member | null;

    constructor(
        parts: Id<Binding> | null,
        wanted: Temporary | LocalName | null,
        manual: boolean,
        capture: Member | null,
    ) {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly receiver: Id<Binding>;
    readonly position: uint32;

    constructor(receiver: Id<Binding>, position: uint32) {
        design();
    }
}
