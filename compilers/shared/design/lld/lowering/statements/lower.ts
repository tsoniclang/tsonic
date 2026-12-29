/** [lld]
 * Owns: Typed body traversal, scopes, returns and body construction
 * Excludes: Syntax
 */

import { design } from "../../design.js";
import { Range } from "../../typing/context/requests.js";
import { type Fragment } from "../frame/required.js";
import type { Arena } from "../../base/identity/arena.js";
import type { Body } from "../../core/bodies/body.js";
import type { Constant } from "../../core/storage/constant.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type TypedBody, type TypedRows } from "../../typing/rows/body.js";
import { Arrows } from "../expressions/closures.js";
import { type Targets } from "../frame/frame.js";

export function operand(
    fragment: Fragment,
    arrows: Arrows,
    targets: Targets,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}

export function gather(rows: TypedRows, range: Range, found: mut<Arrows>): void {
    design();
}

export function arrowsOf(rows: TypedRows, first: uint32): Arrows {
    design();
}

export function lower(
    body: TypedBody,
    arrows: Arrows,
    targets: Targets,
    constants: mut<Arena<Constant>>,
    reports: mut<Reports>,
): List<Body> | null {
    design();
}
