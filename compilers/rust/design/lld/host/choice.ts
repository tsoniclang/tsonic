/** [lld]
 * Owns: Rust host support for choice.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export class Choice<Left, Right> {
    left: Left | null;
    right: Right | null;

    constructor() {
        design();
    }
}

export function isLeft<Left, Right>(choice: Choice<Left, Right>): boolean {
    design();
}

export function leftValue<Left, Right>(choice: Choice<Left, Right>): borrow<Left, choice> {
    design();
}

export function rightValue<Left, Right>(choice: Choice<Left, Right>): borrow<Right, choice> {
    design();
}
