// LLD S4, part 26 §1. A stored null is a Scalar. Only an absent value is a hole.
import { Id } from "../../base/identity/id.js";
import { Shorten } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { Call } from "../../core/operations/call.js";
import {
    storageAllocate,
    storageCapacity,
    storageEnd,
    storageFree,
    storagePut,
    storageSlide,
    type StorageMethod,
    storageTake,
    storageTransfer,
} from "../../core/operations/machine.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { faultThrow } from "../../types/domains/operators.js";
import { Scalar } from "../../types/domains/value.js";
import { carrierBlock } from "../../types/rows/carrier.js";
import type { Account } from "../state/account.js";
import { Shrinking } from "../state/activity.js";
import { give, type Instruction, inputOf, resultOf, take, takeFlat, takeLoan } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Allocation, type Memory } from "../state/memory.js";
import { Escaped } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { CellPlace, emptyCell, type ObjectId, ObjectMark, plainCell } from "../state/value.js";
import { location, objectAt } from "./lists.js";

export function violation(machine: mut<Machine>, source: Source, reason: string): Escaped {
    return new Escaped(faultThrow, reason, machine.keepTrail(source));
}

export function carrierInput(machine: mut<Machine>, code: Verified, call: Call, position: uint32): ObjectId {
    const input = takeLoan(machine, code, inputOf(code, call, position));
    const value = input.value;
    return is<Id<ObjectMark>>(value) ? value : objectAt(machine, location(input));
}

function index(machine: mut<Machine>, source: Source, code: Verified, call: Call, position: uint32): uint32 {
    const value = takeFlat(machine, source, code, inputOf(code, call, position));
    if (!is<Scalar>(value)) {
        throw new Error("Expected a block index");
    }
    return value.bits.word3;
}

function live(memory: Memory, object: ObjectId): boolean {
    const allocation = memory.allocation(object);
    return allocation !== null && !allocation.retired && carrierBlock.same(allocation.kind);
}

export function freeBlock(memory: mut<Memory>, account: mut<Account>, object: ObjectId): string | null {
    if (!live(memory, object)) {
        return "The block was already retired";
    }
    const count = memory.count(object);
    if (!account.takeSteps(count)) {
        return null;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        if (memory.read(object, i).value !== null) {
            return "A block with a live slot cannot be retired";
        }
    }
    memory.retire(object);
    return null;
}

function fits(capacity: uint32, start: uint32, count: uint32): boolean {
    return start <= capacity && count <= capacity - start;
}

// Preflight the whole range. Once the first source moves, no step can fail.
function moveRange(
    memory: mut<Memory>,
    account: mut<Account>,
    destination: CellPlace,
    source: CellPlace,
    count: uint32,
): string | null {
    const from = source.object;
    const to = destination.object;
    const slide = to.same(from);
    const i = source.position;
    const j = destination.position;
    if (!live(memory, to) || !live(memory, from)) {
        return "A range uses a retired block";
    }
    if (!fits(memory.count(from), i, count)) {
        return "The source range exceeds the block";
    }
    if (!fits(memory.count(to), j, count)) {
        return "The destination range exceeds the block";
    }
    if (count === 0 || (slide && i === j)) {
        return null;
    }
    if (!account.takeSteps(count)) {
        return null;
    }
    for (let k: uint32 = 0; k < count; k += 1) {
        if (memory.read(from, i + k).value === null) {
            return "The source range contains an empty slot";
        }
        const at = j + k;
        if (slide && at >= i && at - i < count) {
            continue;
        }
        if (memory.read(to, at).value !== null) {
            return "The destination range would overwrite a live slot";
        }
    }
    for (let k: uint32 = 0; k < count; k += 1) {
        const offset = slide && j > i ? count - 1 - k : k;
        const cell = memory.read(from, i + offset);
        memory.write(from, i + offset, emptyCell);
        memory.write(to, j + offset, cell);
    }
    return null;
}

function end(machine: mut<Machine>, source: Source, site: Instruction, slot: CellPlace): void {
    const block = slot.object;
    const at = slot.position;
    const id = site.id;
    const code: borrow<Verified> = site.code;
    const detached = machine.memory.open(0);
    const cell = machine.memory.read(block, at);
    machine.memory.write(block, at, emptyCell);
    machine.memory.push(detached, cell);
    const element = source.types().argument(site.type, 0);
    machine.depart(code, new Shorten(id), new Shrinking(id, detached, element, 0), null);
}

export function storage(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    action: StorageMethod,
): Escaped | null {
    const code: borrow<Verified> = site.code;
    const call = site.call;
    if (storageAllocate.same(action)) {
        const count = index(machine, source, code, call, 0);
        if (!account.takeSteps(count) || !account.takeObject(count)) {
            return null;
        }
        const block = machine.memory.allocate(count, new Allocation(site.type, carrierBlock, false));
        give(machine, resultOf(call), plainCell(block));
        machine.advance(source);
        return null;
    }
    const block = carrierInput(machine, code, call, 0);
    let reason: string | null = null;
    if (storageFree.same(action)) {
        reason = freeBlock(machine.memory, account, block);
    } else if (!live(machine.memory, block)) {
        reason = "The operation uses a retired block";
    } else if (storageCapacity.same(action)) {
        const bits = new NumericBits(0, 0, 0, machine.memory.count(block));
        give(machine, resultOf(call), plainCell(Scalar.number(domainUInt32, bits)));
    } else {
        const at = index(machine, source, code, call, 1);
        const slot = new CellPlace(block, at);
        if (storageSlide.same(action) || storageTransfer.same(action)) {
            const slide = storageSlide.same(action);
            const from = slide ? block : carrierInput(machine, code, call, 2);
            if (!slide && block.same(from)) {
                return violation(machine, source, "Transfer requires two distinct blocks");
            }
            const i = index(machine, source, code, call, slide ? 2 : 3);
            const count = index(machine, source, code, call, slide ? 3 : 4);
            reason = moveRange(machine.memory, account, slot, new CellPlace(from, i), count);
        } else {
            if (at >= machine.memory.count(block)) {
                return violation(machine, source, "The slot is outside the block");
            }
            const cell = machine.memory.read(block, at);
            if (storagePut.same(action)) {
                if (cell.value !== null) {
                    return violation(machine, source, "Put would overwrite a live slot");
                }
                const input = take(machine, source, account, code, inputOf(code, call, 2));
                if (input !== null) {
                    machine.memory.write(block, at, input);
                }
            } else if (cell.value === null) {
                if (storageTake.same(action)) {
                    reason = "Cannot take an empty slot";
                } else if (storageEnd.same(action)) {
                    reason = "Cannot end an empty slot";
                } else {
                    reason = "Cannot lend an empty slot";
                }
            } else if (storageTake.same(action)) {
                machine.memory.write(block, at, emptyCell);
                give(machine, resultOf(call), cell);
            } else if (storageEnd.same(action)) {
                end(machine, source, site, slot);
                return null;
            } else {
                give(machine, resultOf(call), plainCell(slot));
            }
        }
    }
    if (reason !== null) {
        return violation(machine, source, reason);
    }
    machine.advance(source);
    return null;
}
