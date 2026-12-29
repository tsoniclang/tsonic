/** [lld]
 * Owns: Write a body with the kept rows only, in their old order and with new numbers
 * Excludes: Types, targets
 */

import { design } from "../design.js";
import { Body } from "../core/bodies/body.js";
import { type owned } from "../platform/core.js";
import { type Kept } from "./kept.js";
import { Uses } from "./uses.js";

export function tidy(body: Body, kept: Kept, uses: Uses): Body {
    design();
}

export function withoutIdleNames(body: owned<Body>): Body {
    design();
}

export function withoutIdleRows(body: owned<Body>, kept: Kept): Body {
    design();
}
