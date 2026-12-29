import { MachineTarget, ErrorAction, errorNativeError } from "@core/operations/machine";
import { Id } from "@base/identity/id";
import { Call } from "@core/operations/call";
import { Arithmetic, Bound } from "@core/operations/compute";
import { Choose } from "@core/operations/control";
import type { OperationId } from "@core/operations/operation";
import { Split } from "@core/operations/split";
import { Write } from "@core/operations/transfer";
import { isResult, type Slot } from "@core/storage/slot";
import { opPower } from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import { Cast, Invoke, NumericCall, Reference, type Expression } from "../../tree/expression.js";
import { Assign, Line } from "../../tree/statement.js";
import type { Routine } from "../../tree/routine.js";
import { transfer } from "../operations/transfer.js";
import { operand, whole as taken } from "./operand.js";
import type { Plan } from "./plan.js";

export function location(plan: Plan, id: OperationId): Line {
    const site = plan.program.site(plan.code.body.row(id).origin);
    const module = plan.program.module(site.module);
    const driver = plan.program.driverRoots;
    const entry = driver.start ?? driver.install ?? driver.frame ?? driver.report;
    if (
        module.language() ||
        (entry !== null && site.module.position === plan.program.instance(entry).module.position)
    ) {
        return new Line("", 1, 1, id.position);
    }
    const root = plan.sourceRoot;
    const path = root.isEmpty() ? "" : module.path.startsWith("/") ? module.path : root + module.path;
    const position = plan.program.position(site.module, site.start);
    return new Line(path, position.line + 1, position.column + 1, id.position);
}

export function predicate(plan: Plan, id: OperationId, choice: Choose): Expression | null {
    const at = plan.placement.tests.get(id.position);
    if (at === null) {
        return operand(plan.shapes, plan.code.body, choice.test);
    }
    const op = plan.code.body.row(at).operation;
    if (is<Write>(op)) {
        return taken(plan.shapes, op.value);
    }
    const result = transfer(plan.shapes, plan.code, at, op, plan.placement.copies);
    if (result === null) {
        return null;
    }
    const { value } = move(result);
    return move(value);
}

// A propagated failure has no local site. A checked operation does, even
// when its only failing path is enabled by the target's test setting.
function checks(plan: Plan, body: uint32, id: OperationId, value: Expression): boolean {
    const op = plan.code.body.row(id).operation;
    if (is<Bound>(op)) {
        return op.check(plan.test);
    }
    if (is<Split>(op)) {
        return op.fails;
    }
    if (is<Call>(op)) {
        const target = plan.shapes.selected.index.target(body, id, op);
        if (is<MachineTarget>(target)) {
            const action = target.operation;
            return plan.code.fails(id) || (is<ErrorAction>(action) && errorNativeError.same(action.action));
        }
        return false;
    }
    if (is<Cast>(value)) {
        return value.truncating;
    }
    return is<NumericCall>(value) && is<Arithmetic>(op) && !(op.operator.same(opPower) && floating(op.domain));
}

export function emitValue(plan: Plan, id: OperationId, routine: mut<Routine>, item: owned<Assign>): void {
    const home = plan.placement.homes.get(id.position);
    if (home !== null) {
        item.target = new Reference(home);
        item.install = isResult(plan.code.body.slot(new Id<Slot>(home)));
    }
    if (is<Invoke>(item.value)) {
        item.value.operation = id.position;
        if (is<Call>(plan.code.body.row(id).operation)) {
            item.value.retainsTask = plan.shapes.selected.index.retainsTask(routine.method, id);
        }
    }
    item.fails = plan.code.fails(id);
    if (checks(plan, routine.method, id, item.value)) {
        item.site = routine.sites.len();
        routine.sites.push(location(plan, id));
    }
    routine.add(move(item));
}
