/** [lld]
 * Owns: Inspection of selected native packages for native.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Link } from "./links";

export class Match {
    readonly link: Link | null;
    readonly error: string;
    constructor(link: owned<Link | null>, error: owned<string>) {
        design();
    }
}

export function closeMember(link: Link, actuals: string[], owner: Link, argumentsOfOwner: string[]): Match {
    design();
}

/** [lld] Use the same direct representation for a type parameter closed to String as for String itself. Substitution changes the types and bounds without rewriting the native conversion. Reject unbound conversion parameters. Keep checked bounds and loan origins. */
export function closeLink(link: Link, actuals: string[]): Match {
    design();
}

/** [lld]
 * Replaces whole names in the text of a type.
 */
export function renamed(text: string, names: Map<string, string>): string {
    design();
}

/** [lld]
 * The types of a function as its declaration in TypeScript states them. Classes have their Rust names.
 */
export class Declared {
    inputs: string[];
    result: string;
    constructor(result: owned<string>) {
        design();
    }
}

/** [lld]
 * Consume the closed match. Preserve a failed match. A declaration that requires a string value from a
 * returned string loan selects copy-str on that result alone, including the present arm of an optional.
 * Return the selected link if the forms agree. Report the first disagreement with both signatures otherwise.
 * The origins of a returned loan belong to the declaration. The conversion of the
 * call decides `owned` and `once`, the adapter adds the executor to a callback, and Rust resolves an input `impl Trait`.
 */
export function compareFunction(matched: owned<Match>, declared: Declared, executor: string): Match {
    design();
}

export function compareClass(
    link: Link,
    actuals: string[],
    fields: {
        name: string;
        type: string;
    }[],
): string {
    design();
}
