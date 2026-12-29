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
