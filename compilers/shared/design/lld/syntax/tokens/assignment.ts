/** [lld]
 * Data and work: Assignment token to assignment operator
 * Excludes: desugaring
 */

import { design } from "../../design.js";
import { AssignmentOperator } from "./operation-roles.js";
import { type Terminal } from "./terminals.js";

export function assignment(token: Terminal): AssignmentOperator | null {
    design();
}

export function settles(role: AssignmentOperator): boolean {
    design();
}

export function stepping(token: Terminal): AssignmentOperator | null {
    design();
}
