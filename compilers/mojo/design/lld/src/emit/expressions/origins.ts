/** [lld]
 * Owns: The origin of a loan that several branches can supply, and the one cast to a proven origin.
 * Excludes: The owner of a returned loan, which returning.ts selects, and the variable of the choice.
 */

import { design } from "../../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { PassingMode, TypeId } from "@types/rows/type-rows";
import type { Type } from "../../tree/type.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Held } from "../frame/held.js";
import type { Link } from "../frame/link.js";
import type { Reading } from "../frame/source.js";

/** [lld] Collect the backing roots from Use.support of every branch. A root behind a stored loan, an undeclared local or a union view has no name here, and the variable keeps the erased origin. */
export class Owners {
    constructor(type: TypeId, mode: PassingMode) {
        design();
    }

    add(this: mut<Owners>, reading: Reading, frame: mut<Frame>, use: Use, source: TypeId): void {
        design();
    }

    /** [lld] origin_of(rows, spare). Constants alone give the static origin. A read of a place that can change is immutable. */
    origin(link: mut<Link>): Id<Type> | null {
        design();
    }
}

/** [lld] within, withinmut or withintext with the proven origin. Mojo does not convert the origin of a list element or an optional payload to the one of its owner. */
export function grant(link: mut<Link>, origin: Id<Type>, value: ExpressionId, held: Held): ExpressionId {
    design();
}

/** [lld] The loan of one branch. An optional result takes its arm or None, and Mojo makes the optional. */
export function granted(
    link: mut<Link>,
    origin: Id<Type>,
    type: TypeId,
    source: TypeId,
    mode: PassingMode,
    value: ExpressionId,
): ExpressionId {
    design();
}
