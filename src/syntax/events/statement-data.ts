import { AssignmentOperator, LocalBinding } from "../tokens/operation-roles.js";
import type { Children } from "./events.js";
import { Assignment, Local } from "../nodes/statement.js";

export function localBinding(parts: Children, role: LocalBinding): Local {
    return new Local(role, parts.at(0), parts.count === 3 ? parts.at(1) : null, parts.last());
}

export function write(parts: Children, operator: AssignmentOperator): Assignment {
    return new Assignment(operator, parts.at(0), parts.at(1));
}
