import { AssignmentOperator, LocalBinding, evaluateStatement, evaluateForUpdate } from "./operation-roles.js";
import { is, type uint32 } from "../platform/core.js";
import type { Children } from "./events.js";
import { Assignment, Evaluation, ForLoop, Handler, Local, Protected, Uninitialized } from "./statement.js";

function initializer(parts: Children): boolean {
    if (parts.count < 2) return false;
    const first = parts.data(0);
    if (is<Local>(first) || is<Uninitialized>(first)) return true;
    return is<Evaluation>(first) && first.role.same(evaluateStatement);
}

function hasUpdate(parts: Children): boolean {
    if (parts.count < 2) return false;
    const update = parts.data(parts.count - 2);
    return is<Evaluation>(update) && update.role.same(evaluateForUpdate);
}

export function forLoop(parts: Children): ForLoop {
    const first = initializer(parts) ? parts.at(0) : null;
    const slot: uint32 = first === null ? 0 : 1;
    const update = hasUpdate(parts) ? parts.at(parts.count - 2) : null;
    const end = parts.count - (update === null ? 1 : 2);
    const test = slot < end ? parts.at(slot) : null;
    return new ForLoop(first, test, update, parts.last());
}

export function protection(parts: Children): Protected {
    const handler = is<Handler>(parts.data(1)) ? parts.at(1) : null;
    return new Protected(parts.at(0), handler, parts.optional(handler === null ? 1 : 2));
}

export function localBinding(parts: Children, role: LocalBinding): Local {
    return new Local(role, parts.at(0), parts.count === 3 ? parts.at(1) : null, parts.last());
}

export function write(parts: Children, operator: AssignmentOperator): Assignment {
    return new Assignment(operator, parts.at(0), parts.at(1));
}
