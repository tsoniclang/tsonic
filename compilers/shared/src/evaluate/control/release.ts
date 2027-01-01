import type { Verified } from "../../core/bodies/verified.js";
import { Value } from "../../core/bodies/ways.js";
import { Write } from "../../core/operations/transfer.js";
import { freeBlock, violation } from "../operations/storage.js";
import { carrierBlock, carrierUnsafeCell } from "../../types/rows/carrier.js";
import { shrink } from "../operations/lists.js";
import { codeOf, ownedCapture } from "../state/frame.js";
import type { ClosureKey, InstanceId } from "../../core/storage/key.js";
import { ArmPart, type CleanupPart, ElementsPart, FieldPart } from "../../core/storage/layout.js";
import {
    type Site,
    FailedEnd,
    Possible,
    Replace,
    ByFlag,
    type ActionId,
    EndRemaining,
    IfReady,
    Install,
    Lose,
    Range,
    type Release,
    RunEnd,
    Select,
} from "../../core/bodies/release.js";
import { Id } from "../../base/identity/id.js";
import { Error, is, type mut } from "../../platform/core.js";
import { InterfaceType, Signature } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { Captures, Discarding, Draining, Elements, Held, Installing, Selected, Shrinking } from "../state/activity.js";
import { hook } from "./call.js";
import { owned, put, resolve, slotCell, slotPlace } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { type Escaped, NeededInstance } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { type Cell, CellPlace, emptied, FunctionValue, ObjectMark, ShownValue } from "../state/value.js";

function cellOf(machine: Machine, discarding: Discarding): Cell {
    return machine.memory.read(discarding.location.object, discarding.location.position);
}

// The value is gone, and what it consisted of is released.
function finish(machine: mut<Machine>, discarding: Discarding): void {
    const cell = emptied(cellOf(machine, discarding));
    machine.pop();
    machine.memory.write(discarding.location.object, discarding.location.position, cell);
}

function next(machine: mut<Machine>, discarding: Discarding): void {
    machine.replace(new Discarding(discarding.location, discarding.type, discarding.position + 1));
}

// A function value and an interface value know themselves what they own.
function hidden(machine: mut<Machine>, source: Source, discarding: Discarding): void {
    const value = cellOf(machine, discarding).value;
    finish(machine, discarding);
    if (is<FunctionValue>(value)) {
        const environment = value.environment;
        const target = value.target;
        if (environment === null || !is<Id<ClosureKey>>(target)) {
            return;
        }
        const count = machine.memory.count(environment);
        machine.push(new Captures(environment, target, count));
    } else if (is<ShownValue>(value)) {
        const place = value.inside;
        if (value.owner && is<CellPlace>(place)) {
            machine.push(new Discarding(place, source.delivery(value.delivery).concrete, 0));
        }
    } else {
        throw new Error("Expected a function or an interface value");
    }
}

// Null, or the hook that is not ready.
function begin(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    discarding: Discarding,
): NeededInstance | Escaped | null {
    const value = cellOf(machine, discarding).value;
    if (value === null) {
        throw new Error("The value is released twice");
    }
    if (is<Id<ObjectMark>>(value)) {
        const allocation = machine.memory.allocation(value);
        if (allocation !== null && allocation.type.same(discarding.type)) {
            if (carrierBlock.same(allocation.kind)) {
                const reason = freeBlock(machine.memory, account, value);
                if (reason !== null) {
                    return violation(machine, source, reason);
                }
            } else if (carrierUnsafeCell.same(allocation.kind)) {
                if (allocation.retired) {
                    return violation(machine, source, "The interior cell was already opened");
                }
                machine.memory.retire(value);
                finish(machine, discarding);
                const element = source.types().argument(discarding.type, 0);
                machine.push(new Discarding(new CellPlace(value, 0), element, 0));
                return null;
            }
            finish(machine, discarding);
            return null;
        }
    }
    const shape = source.types().at(discarding.type).shape;
    if (is<Signature>(shape) || is<InterfaceType>(shape)) {
        hidden(machine, source, discarding);
        return null;
    }
    const cleanup = source.cleanup(discarding.type);
    if (cleanup === null) {
        finish(machine, discarding);
        return null;
    }
    const id: InstanceId | null = cleanup.hook;
    if (id === null) {
        next(machine, discarding);
        return null;
    }
    if (!source.ready(id)) {
        return new NeededInstance(id);
    }
    if (!account.takeSteps(1)) {
        return null;
    }
    next(machine, discarding);
    hook(machine, source, account, id, discarding.location);
    return null;
}

function part(machine: mut<Machine>, account: mut<Account>, discarding: Discarding, row: CleanupPart): void {
    const cell = cellOf(machine, discarding);
    if (is<ArmPart>(row)) {
        const arm = cell.arm;
        // An arm before this one may have been the active one, and then the cell is empty.
        if (arm !== null && arm.same(row.type) && account.takeSteps(1)) {
            machine.push(new Discarding(discarding.location, row.type, 0));
        }
        return;
    }
    if (!account.takeSteps(1)) {
        return;
    }
    const object = cell.value;
    if (!is<Id<ObjectMark>>(object)) {
        throw new Error("Expected an object");
    }
    if (is<FieldPart>(row)) {
        machine.push(new Discarding(new CellPlace(object, row.position), row.type, 0));
    } else if (is<ElementsPart>(row)) {
        const count = machine.memory.count(object);
        machine.push(new Elements(object, row.type, count));
    } else {
        throw new Error("No shared value exists in the compiler");
    }
}

// The hook of a value, or its next part.
export function discard(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    discarding: Discarding,
): NeededInstance | Escaped | null {
    if (discarding.position === 0) {
        return begin(machine, source, account, discarding);
    }
    const cleanup = source.cleanup(discarding.type);
    if (cleanup === null) {
        throw new Error("The type has no cleanup");
    }
    if (discarding.position > cleanup.parts.count) {
        finish(machine, discarding);
        return null;
    }
    next(machine, discarding);
    part(machine, account, discarding, source.part(cleanup.parts, discarding.position - 1));
    return null;
}

// An element that was never written is zero and owns nothing.
export function element(machine: mut<Machine>, account: mut<Account>, elements: Elements): void {
    if (elements.left === 0) {
        machine.pop();
        return;
    }
    if (!account.takeSteps(1)) {
        return;
    }
    const position = elements.left - 1;
    machine.replace(new Elements(elements.object, elements.type, position));
    if (!machine.memory.has(elements.object, position) || machine.memory.gap(elements.object, position)) {
        return;
    }
    machine.push(new Discarding(new CellPlace(elements.object, position), elements.type, 0));
}

export function capture(machine: mut<Machine>, source: Source, account: mut<Account>, captures: Captures): void {
    let left = captures.left;
    while (left !== 0) {
        left -= 1;
        const type = ownedCapture(source.closure(captures.closure).code.body, left);
        if (type === null) {
            continue;
        }
        if (!account.takeSteps(1)) {
            return;
        }
        if (source.cleanup(type) === null) {
            continue;
        }
        machine.replace(new Captures(captures.environment, captures.closure, left));
        machine.push(new Discarding(new CellPlace(captures.environment, left), type, 0));
        return;
    }
    machine.pop();
}

// Only published changes write flags. A replacement keeps the arrival rank through Install.
function end(machine: mut<Machine>, source: Source, code: Verified, id: ActionId, step: Release): void {
    const when = step.when;
    if (is<IfReady>(when)) {
        throw new Error("Suspension during evaluation");
    }
    if (is<ByFlag>(when) && !machine.isSet(when.flag)) {
        return;
    }
    machine.pass(id);
    if (step.plain) {
        return;
    }
    const place = owned(resolve(machine, source, code, step.place));
    machine.push(new Discarding(place, code.body.place(step.place).type, 0));
}

function lose(machine: mut<Machine>, code: Verified, work: Lose): void {
    const result = work.result;
    if (!is<Value>(result)) {
        return;
    }
    const cell = slotCell(machine, code, result.slot);
    if (cell.value === null) {
        return;
    }
    const place = slotPlace(machine, code, result.slot);
    if (result.mode.owned()) {
        machine.push(new Discarding(place, result.type, 0));
    } else {
        machine.memory.write(place.object, place.position, emptied(cell));
    }
}

function range(machine: mut<Machine>, account: mut<Account>, draining: Draining, live: Range): boolean {
    const parts = draining.detached;
    if (is<Shrinking>(parts)) {
        if (!parts.operation.same(live.bounds)) {
            throw new Error("Different shortened list");
        }
        return shrink(machine, account, parts);
    }
    if (!is<Installing>(parts) || !parts.operation.same(live.bounds)) {
        throw new Error("Missing detached interval");
    }
    if (draining.cursor === 0) {
        machine.push(new Discarding(parts.place, parts.type, 0));
        return true;
    }
    machine.memory.write(parts.place.object, parts.place.position, parts.value);
    return false;
}

function remaining(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    draining: Draining,
    work: EndRemaining,
): boolean {
    const code = codeOf(source, machine.frame().code);
    const parts = code.remaining(work.parts);
    const live = parts.live;
    if (is<Range>(live)) {
        return range(machine, account, draining, live);
    }
    if (draining.cursor !== 0) {
        return false;
    }
    const held = draining.detached;
    const site = code.start(draining.departure.start).site;
    if (is<Held>(held) && is<Replace>(site)) {
        const occupied = held.occupied;
        if (occupied === null || !occupied.same(work.parts)) {
            throw new Error("Unselected replacement parts");
        }
        const write = code.body.rows.operations.at(site.write).operation;
        if (!is<Write>(write)) {
            throw new Error("Replacement without a write");
        }
        const type = write.view ?? code.body.rows.places.at(write.place).type;
        machine.push(new Discarding(held.place, type, 0));
    } else {
        const place = slotPlace(machine, code, parts.source);
        const type = code.body.rows.slots.at(parts.source).type;
        machine.push(new Discarding(place, type, 0));
    }
    return true;
}

function finishAction(machine: mut<Machine>, code: Verified, draining: Draining, id: ActionId): void {
    const action = code.action(id);
    const error = draining.error;
    if (error === null) {
        machine.replace(new Draining(draining.departure, action.then, 0, draining.detached, null));
        return;
    }
    const failed = action.failure;
    if (!is<Possible>(failed)) {
        throw new Error("Impossible end failure");
    }
    machine.pop();
    // The failure answer already includes all the remaining common suffixes.
    while (is<Selected>(machine.top())) {
        machine.pop();
    }
    const site: Site = new FailedEnd(id);
    machine.depart(code, site, draining.detached, error);
    const current = machine.top();
    if (!is<Draining>(current) || !current.departure.route.same(failed.route)) {
        throw new Error("Different end failure");
    }
}

export function release(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    draining: Draining,
    id: ActionId,
): void {
    const code = codeOf(source, machine.frame().code);
    const action = code.action(id);
    const work = action.work;
    // An Install is the store of the Write already charged by the machine.
    if (draining.cursor === 0 && !is<Install>(work) && !account.takeSteps(1)) {
        return;
    }
    if (is<Select>(work)) {
        const arm = machine.isSet(work.flag) ? work.yes : work.no;
        machine.pass(id);
        machine.replace(new Selected(action.then));
        machine.push(new Draining(draining.departure, arm, 0, draining.detached, null));
        return;
    }
    if (is<EndRemaining>(work)) {
        if (draining.cursor === 0) {
            machine.pass(id);
        }
        machine.replace(draining.advance());
        if (remaining(machine, source, account, draining, work)) {
            return;
        }
    } else if (draining.cursor === 0) {
        machine.replace(draining.advance());
        if (is<RunEnd>(work)) {
            end(machine, source, code, id, code.release(work.step));
        } else {
            machine.pass(id);
            if (is<Install>(work)) {
                const held = draining.detached;
                if (!is<Held>(held)) {
                    throw new Error("Missing prepared value");
                }
                put(machine, account, held.place, held.value);
            } else {
                lose(machine, code, work);
            }
        }
        return;
    }
    finishAction(machine, code, draining, id);
}
