import { codeOf } from "../state/frame.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureKey, InstanceId } from "../../core/storage/key.js";
import { ArmPart, type CleanupPart, ElementsPart, FieldPart } from "../../core/storage/layout.js";
import { ByFlag, Either, type ReleaseListId, type ReleaseStep } from "../../core/bodies/release.js";
import { Id } from "../../base/identity/id.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { InterfaceType, Signature, type TypeId } from "../../types/rows/type-rows.js";
import type { Account } from "../state/account.js";
import { Captures, Departure, Discarding, Draining, Elements, Selected } from "../state/activity.js";
import { hook } from "./call.js";
import { owned, resolve } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { NeededInstance } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { type Cell, CellPlace, emptied, FunctionValue, ObjectMark, ShownValue } from "../state/value.js";

// The next step of a list. A value that it releases goes on top of the list.
export function release(machine: mut<Machine>, source: Source, account: mut<Account>, draining: Draining,
    list: ReleaseListId): void {
    if (!account.takeSteps(1)) return;
    const code = codeOf(source, machine.frame().code);
    const row = code.facts.lists.at(list);
    const step: ReleaseStep = code.facts.releases.at(row.step);
    machine.replace(new Draining(row.rest, draining.then, draining.error));
    if (is<Either>(step)) {
        const own = machine.isSet(step.flag) ? step.first : step.second;
        machine.push(new Draining(own, new Selected(), null));
        return;
    }
    const when = step.when;
    if (step.plain || (is<ByFlag>(when) && !machine.isSet(when.flag))) return;
    // The scope of the flag can still be open, and then the flag is read again.
    if (is<ByFlag>(when) && is<Departure>(draining.then)) machine.clear(when.flag);
    const place = owned(resolve(machine, source, code, step.place));
    machine.push(new Discarding(place, step.type, 0));
}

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
        if (environment === null || !is<Id<ClosureKey>>(target)) return;
        const count = machine.memory.count(environment);
        machine.push(new Captures(environment, target, count));
    } else if (is<ShownValue>(value)) {
        const place = value.inside;
        if (value.owner && is<CellPlace>(place)) {
            machine.push(new Discarding(place, source.delivery(value.delivery).concrete, 0));
        }
    } else throw new Error("Expected a function or an interface value");
}

// Null, or the hook that is not ready.
function begin(machine: mut<Machine>, source: Source, account: mut<Account>,
    discarding: Discarding): NeededInstance | null {
    if (cellOf(machine, discarding).value === null) throw new Error("The value is released twice");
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
    if (!source.ready(id)) return new NeededInstance(id);
    if (!account.takeSteps(1)) return null;
    next(machine, discarding);
    hook(machine, source, account, id, discarding.location);
    return null;
}

function part(machine: mut<Machine>, discarding: Discarding, row: CleanupPart): void {
    const cell = cellOf(machine, discarding);
    if (is<ArmPart>(row)) {
        const arm = cell.arm;
        // An arm before this one may have been the active one, and then the cell is empty.
        if (arm !== null && arm.same(row.type)) machine.push(new Discarding(discarding.location, row.type, 0));
        return;
    }
    const object = cell.value;
    if (!is<Id<ObjectMark>>(object)) throw new Error("Expected an object");
    if (is<FieldPart>(row)) machine.push(new Discarding(new CellPlace(object, row.position), row.type, 0));
    else if (is<ElementsPart>(row)) {
        const count = machine.memory.count(object);
        machine.push(new Elements(object, row.type, count));
    } else throw new Error("No shared value exists in the compiler");
}

// The hook of a value, or its next part.
export function discard(machine: mut<Machine>, source: Source, account: mut<Account>,
    discarding: Discarding): NeededInstance | null {
    if (discarding.position === 0) return begin(machine, source, account, discarding);
    const cleanup = source.cleanup(discarding.type);
    if (cleanup === null) throw new Error("The type has no cleanup");
    if (discarding.position > cleanup.parts.count) {
        finish(machine, discarding);
        return null;
    }
    if (!account.takeSteps(1)) return null;
    next(machine, discarding);
    part(machine, discarding, source.part(cleanup.parts, discarding.position - 1));
    return null;
}

// An element that was never written is zero and owns nothing. Neither does the place of an entry that was removed.
export function element(machine: mut<Machine>, account: mut<Account>, elements: Elements): void {
    if (elements.left === 0) {
        machine.pop();
        return;
    }
    if (!account.takeSteps(1)) return;
    const position = elements.left - 1;
    machine.replace(new Elements(elements.object, elements.type, position));
    if (!machine.memory.has(elements.object, position) || machine.memory.gap(elements.object, position)) return;
    machine.push(new Discarding(new CellPlace(elements.object, position), elements.type, 0));
}

function capturedType(source: Source, captures: Captures, position: uint32): TypeId | null {
    const body: borrow<Body> = source.closure(captures.closure).code.body;
    const slot = body.rows.slots.at(body.rows.pool.at(body.captures, position));
    return slot.content.owned() && source.cleanup(slot.type) !== null ? slot.type : null;
}

export function capture(machine: mut<Machine>, source: Source, account: mut<Account>, captures: Captures): void {
    let left = captures.left;
    while (left !== 0) {
        left -= 1;
        const type = capturedType(source, captures, left);
        if (type === null) continue;
        if (!account.takeSteps(1)) return;
        machine.replace(new Captures(captures.environment, captures.closure, left));
        machine.push(new Discarding(new CellPlace(captures.environment, left), type, 0));
        return;
    }
    machine.pop();
}
