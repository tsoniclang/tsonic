import { Edge, wayEnded } from "../../core/bodies/edge.js";
import { CaptureSlot } from "../../core/storage/slot.js";
import type { Id } from "../../base/identity/id.js";
import { ArrayBuild, ArrayFill, Begin, ClosureBuild, Complete, InterfaceBuild, Join, Quoted, Widen } from "../../core/operations/build.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { Arithmetic, Bound, Compare, Convert, Find, Not, OpenCompute, Test, Unary } from "../../core/operations/compute.js";
import { Background, Advance, Await, Choose, Leave, Loop, Protect, Scope, Start, Yield, Produce } from "../../core/operations/control.js";
import type { ModuleConstantKey } from "../../core/storage/key.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { Split } from "../../core/operations/split.js";
import type { Operand, Place } from "../../core/storage/place.js";
import { Borrow, Copy, Move, Pin, Unpin, Write } from "../../core/operations/transfer.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Replace } from "../../core/bodies/release.js";
import { Error, is, type mut } from "../../platform/core.js";
import { familyList, familyMap, familyText } from "../../types/builtins/operations.js";
import { hasEntries } from "../../types/domains/domains.js";
import { compareExternal, type Fault, PlainSubject, platformPower } from "../../types/domains/operators.js";
import type { Account } from "../state/account.js";
import { Captures, Growth, Discarding, Draining, Elements, Selected, Steps } from "../state/activity.js";
import { build, outside } from "../operations/build.js";
import { call, grow, neededByCall, request } from "./call.js";
import { compute } from "../operations/compute.js";
import { control, deliver, fail } from "./control.js";
import { codeOf } from "../state/frame.js";
import { Atomic, type MachineOp, Interior, ListAction, MachineTarget, ReplaceValue, ScalarUnit, SliceAction, Storage } from "../../core/operations/machine.js";
import { atomic } from "../operations/atomics.js";
import { interior } from "../operations/interior.js";
import { storage } from "../operations/storage.js";
import { ListCall, memberAction } from "../operations/lists.js";
import { scalarUnit, TextCall } from "../operations/texts.js";
import { Instruction, otherMember } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { MapCall } from "../operations/maps.js";
import { NeededConstant, type NeededInstance, type Outcome, Prohibited, Refused } from "../state/outcome.js";
import { capture, discard, element, release } from "./release.js";
import { advance, divide } from "../operations/parts.js";
import type { Source } from "../state/source.js";
import { hold, replace, transfer } from "../operations/transfer.js";

// Only the operand of a request can stand behind a test that did not run. Everywhere else such a value is an error of the compiler.
function behindTest(machine: Machine, source: Source): boolean { return machine.depth() === 1 && source.operand(); }

// Only an access to a capture can need an environment. A private root has none.
function unready(machine: mut<Machine>, source: Source, code: Verified,
    operand: Operand): NeededConstant | Prohibited | null {
    if (!is<Id<Place>>(operand)) return null;
    const root = code.body.rows.places.at(operand).root;
    if (is<Id<ModuleConstantKey>>(root)) {
        return source.constant(root) === null ? new NeededConstant(root) : null;
    }
    if (is<CaptureSlot>(code.body.rows.slots.at(root).role) && machine.frame().environment === null) {
        return new Prohibited(machine.keepTrail(source), false, null);
    }
    const other = behindTest(machine, source) ? otherMember(machine, source, code, operand) : null;
    return other === null ? null : new Prohibited(machine.keepTrail(source), false, other);
}

// Check places before any transfer or release of the previous value.
function needed(machine: mut<Machine>, source: Source, code: Verified,
    operation: Operation): NeededInstance | NeededConstant | Prohibited | null {
    if (is<Call>(operation)) return neededByCall(machine, source, code, operation);
    if (is<Write>(operation)) return unready(machine, source, code, operation.place);
    if (is<Move>(operation)) return unready(machine, source, code, operation.place);
    if (is<Copy>(operation)) return unready(machine, source, code, operation.place);
    if (is<Borrow>(operation)) return unready(machine, source, code, operation.place);
    if (is<Widen>(operation)) {
        const other = behindTest(machine, source) ? outside(machine, source, code, operation) : null;
        return other === null ? null : new Prohibited(machine.keepTrail(source), false, other);
    }
    if (is<Test>(operation)) return unready(machine, source, code, operation.place);
    if (is<Find>(operation)) return unready(machine, source, code, operation.map) ?? unready(machine, source, code, operation.key);
    if (is<Choose>(operation)) return unready(machine, source, code, operation.test);
    if (is<Unary>(operation)) return unready(machine, source, code, operation.operand);
    if (is<Not>(operation)) return unready(machine, source, code, operation.operand);
    if (is<Split>(operation)) return unready(machine, source, code, operation.at);
    if (is<Convert>(operation)) return unready(machine, source, code, operation.operand);
    if (is<OpenCompute>(operation)) throw new Error("Evaluation of a template");
    if (is<Bound>(operation)) return unready(machine, source, code, operation.index) ?? unready(machine, source, code, operation.length);
    if (is<Arithmetic>(operation)) {
        if (platformPower(operation.operator, operation.domain)) return new Prohibited(machine.keepTrail(source), false, null);
        return unready(machine, source, code, operation.left) ?? unready(machine, source, code, operation.right);
    }
    if (is<Compare>(operation)) {
        const subject = operation.subject;
        if (is<PlainSubject>(subject) && subject.same(compareExternal)) return new Prohibited(machine.keepTrail(source), false, null);
        return unready(machine, source, code, operation.left) ?? unready(machine, source, code, operation.right);
    }
    return null;
}

function write(machine: mut<Machine>, source: Source, account: mut<Account>, id: OperationId, operation: Write): void {
    const code = codeOf(source, machine.frame().code);
    const held = hold(machine, source, account, code, operation);
    if (held !== null) machine.depart(code, new Replace(id), held, null);
}

// Operations that are complete at once, or fail.
function simple(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified,
    operation: Operation): Fault | Prohibited | null {
    if (is<Move>(operation) || is<Copy>(operation) || is<Borrow>(operation)) {
        return transfer(machine, source, account, code, operation);
    }
    if (is<Begin>(operation) || is<Complete>(operation) || is<ArrayBuild>(operation) || is<ArrayFill>(operation)
        || is<ClosureBuild>(operation) || is<InterfaceBuild>(operation) || is<Widen>(operation)
        || is<Join>(operation) || is<Quoted>(operation)) {
        build(machine, source, account, code, operation);
        return null;
    }
    if (is<Arithmetic>(operation) || is<Unary>(operation) || is<Compare>(operation) || is<Not>(operation)
        || is<Convert>(operation) || is<Bound>(operation) || is<Test>(operation) || is<Find>(operation)) {
        return compute(machine, source, code, operation);
    }
    if (is<Parts>(operation)) return divide(machine, source, account, code, operation);
    if (is<Pin>(operation) || is<Unpin>(operation)) return null;
    throw new Error("Unexpected operation");
}

function list(machine: mut<Machine>, source: Source, account: mut<Account>, site: Instruction, action: ListAction | SliceAction): void {
    const result = new ListCall(source, site, action).run(machine, source, account);
    if (is<Growth>(result)) grow(machine, source, account, result);
    else if (result !== null) fail(machine, source, account, site.id, result);
}

function instruction(machine: mut<Machine>, source: Source, account: mut<Account>, site: Instruction, op: MachineOp): Outcome | null {
    if (is<Storage>(op)) return storage(machine, source, account, site, op.action);
    if (is<Interior>(op)) return interior(machine, source, account, site, op.action);
    if (is<Atomic>(op)) return atomic(machine, source, account, site, op);
    if (is<ListAction>(op) || is<SliceAction>(op)) list(machine, source, account, site, op);
    else if (is<ScalarUnit>(op)) {
        const fault = scalarUnit(machine, source, site, op.action);
        if (fault !== null) fail(machine, source, account, site.id, fault);
        else machine.advance(source);
    } else if (is<ReplaceValue>(op)) {
        replace(machine, source, account, site.code, site.call);
        machine.advance(source);
    } else return call(machine, source, account, site.code, site.call);
    return null;
}

function operate(machine: mut<Machine>, source: Source, account: mut<Account>, id: OperationId): Outcome | null {
    const code = codeOf(source, machine.frame().code);
    const operation = code.body.rows.operations.at(id).operation;
    machine.current = id;
    const missing = needed(machine, source, code, operation);
    if (missing !== null) return missing;
    if (!account.takeSteps(1)) return null;
    if (is<Call>(operation)) {
        const target = operation.target;
        if (is<MachineTarget>(target)) {
            const site = new Instruction(code, id, operation, target.type);
            return instruction(machine, source, account, site, target.operation);
        }
        if (!is<BuiltInTarget>(target)) return call(machine, source, account, code, operation);
        const family = target.operation.family;
        if (family.same(familyText)) {
            const fault = new TextCall(code, operation, target).run(machine, source, account);
            if (fault === null) machine.advance(source);
            else fail(machine, source, account, id, fault);
            return null;
        }
        // Maps and sets share count, clear and reserve with lists. Replacing a place works on every type.
        if (family.same(familyMap) || (family.same(familyList) && hasEntries(source.types().kind(target.type)))) {
            if (new MapCall(code, operation, target, id).run(machine, source, account)) machine.advance(source);
            return null;
        }
        if (target.operation.replaces()) {
            replace(machine, source, account, code, operation);
            machine.advance(source);
            return null;
        }
        if (!family.same(familyList)) return call(machine, source, account, code, operation);
        const site = new Instruction(code, id, operation, target.type);
        list(machine, source, account, site, memberAction(target.operation));
        return null;
    }
    if (is<Scope>(operation) || is<Choose>(operation) || is<Loop>(operation) || is<Protect>(operation)
        || is<Leave>(operation)) {
        control(machine, source, account, id, operation);
    } else if (is<Write>(operation)) write(machine, source, account, id, operation);
    else if (is<Advance>(operation)) {
        if (is<Produce>(operation.item)) return new Prohibited(machine.keepTrail(source), false, null);
        if (advance(machine, source, account, code, operation)) machine.advance(source);
        else if (account.shortage() === null) machine.depart(code, new Edge(id, wayEnded), null, null);
    } else if (is<Start | Background>(operation) || is<Await>(operation) || is<Yield>(operation)) {
        return new Prohibited(machine.keepTrail(source), false, null);
    } else {
        const fault = simple(machine, source, account, code, operation);
        if (is<Prohibited>(fault)) return fault;
        if (fault === null) machine.advance(source);
        else fail(machine, source, account, id, fault);
    }
    return null;
}

// One operation, one release or one end. Null if there is more to do.
function step(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome | null {
    const activity = machine.top();
    if (is<Steps>(activity)) {
        const id = activity.cursor.current(codeOf(source, machine.frame().code).body);
        if (id === null) throw new Error("Unrouted end of block");
        return operate(machine, source, account, id);
    }
    if (is<Draining>(activity)) {
        if (activity.action !== null) {
            release(machine, source, account, activity, activity.action);
            return null;
        }
        machine.pop();
        const top = machine.top();
        if (!is<Selected>(top)) return deliver(machine, source, account, activity.departure);
        machine.replace(new Draining(activity.departure, top.then, 0, activity.detached, null));
        return null;
    }
    if (is<Discarding>(activity)) return discard(machine, source, account, activity);
    if (is<Elements>(activity)) element(machine, account, activity);
    else if (is<Captures>(activity)) capture(machine, source, account, activity);
    else throw new Error("Unfinished evaluation activity");
    return null;
}

function next(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome {
    while (true) {
        const shortage = account.shortage();
        if (shortage !== null) {
            return new Refused(shortage, machine.depth() === 0 ? null : machine.keepTrail(source));
        }
        const outcome = step(machine, source, account);
        if (outcome !== null) return outcome;
    }
}

// Runs until there is a result, or until something is needed. In that case the same machine can run again.
export function run(machine: mut<Machine>, source: Source, account: mut<Account>): Outcome {
    if (!machine.started()) request(machine, source, account);
    const outcome = next(machine, source, account);
    if (is<NeededInstance>(outcome) || is<NeededConstant>(outcome)) return outcome;
    for (let left = machine.depth(); left > 0; left -= 1) account.leave();
    return outcome;
}
