/** [lld]
 * Data and work: Place local and assignment edges
 * Excludes: recognizing a clause by its child case
 */

import { design } from "../../design.js";
import { AssignmentOperator, LocalBinding } from "../tokens/operation-roles.js";
import type { Children } from "./events.js";
import { Assignment, Local } from "../nodes/statement.js";

export function localBinding(parts: Children, role: LocalBinding): Local {
    design();
}

export function write(parts: Children, operator: AssignmentOperator): Assignment {
    design();
}
