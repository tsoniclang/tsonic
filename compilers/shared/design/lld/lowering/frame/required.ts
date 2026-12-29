/** [lld]
 * Responsibility: Determine the original regions of the private operand's free places and supply the verification
 *   captures
 */

import { design } from "../../design.js";
import { type borrow } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import type { Range } from "../../typing/context/requests.js";
import { Enclosed } from "./frame.js";

export class Fragment {
    readonly rows: borrow<TypedRows, rows>;
    readonly range: borrow<Range, range>;
    readonly input: ExpressionId;

    constructor(rows: TypedRows, range: Range, input: ExpressionId) {
        design();
    }
}

export function freePlaces(rows: TypedRows, range: Range): List<Enclosed> {
    design();
}
