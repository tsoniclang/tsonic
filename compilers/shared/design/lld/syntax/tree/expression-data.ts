/** [lld]
 * Data and work: Place operand edges and summarize literal operands
 * Excludes: inferring operand roles or folding constants
 */

import { design } from "../../design.js";
import type { Assignment } from "../nodes/statement.js";
import type { Children } from "../events/events.js";
import { FieldValue, type Expression } from "../nodes/expression.js";
import { type Operation } from "../grammar/precedence.js";

export function fieldValue(parts: Children): FieldValue {
    design();
}

export function expression(operation: Operation, parts: Children): Expression | Assignment {
    design();
}
