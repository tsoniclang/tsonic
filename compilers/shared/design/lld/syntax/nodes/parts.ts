/** [lld]
 * Owns: the rows of a pattern: its parts, the rest, a gap, a new name
 * Excludes: reading them
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Child, Siblings } from "./children.js";

export class Parts implements ImplicitlyCopyable {
    readonly named: boolean;
    readonly items: Siblings;

    constructor(named: boolean, items: Siblings) {
        design();
    }
}

export class Part implements ImplicitlyCopyable {
    readonly field: Child | null;
    readonly target: Child;
    readonly other: Child | null;

    constructor(field: Child | null, target: Child, other: Child | null) {
        design();
    }
}

export class RestPart implements ImplicitlyCopyable {
    readonly target: Child;

    constructor(target: Child) {
        design();
    }
}

export class GapPart implements ImplicitlyCopyable {}

export class PartName implements ImplicitlyCopyable {
    readonly name: Child;

    constructor(name: Child) {
        design();
    }
}

export type Destructured = Parts | Part | RestPart | GapPart | PartName;
