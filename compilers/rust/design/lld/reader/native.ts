/** [lld]
 * Owns: Inspection of selected native packages for native.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Link } from "./links";

export class Match {
    readonly link: Link | null;
    readonly error: string;
    constructor(link: owned<Link | null>, error: string) {
        design();
    }
}

export function closeMember(link: Link, actuals: string[], owner: Link, argumentsOfOwner: string[]): Match {
    design();
}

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
    constructor(result: string) {
        design();
    }
}

/** [lld]
 * The first difference between a declared function and the Rust function that it names, with both signatures.
 * The text is empty when the types agree. The origins of a returned loan belong to the declaration. The conversion of the
 * call decides `owned` and `once`, the adapter adds the executor to a callback, and Rust resolves an input `impl Trait`.
 */
export function compareFunction(link: Link, declared: Declared, executor: string): string {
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
