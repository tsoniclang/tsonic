import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { SlotAccess } from "@program/reads/slot-access";
import {
    MachineUnit,
    Aggregate,
    ArmTest,
    Binary,
    Cast,
    CollectionCall,
    Environment,
    type Expression,
    Invoke,
    Negated,
    NumericCall,
    OptionalElement,
    Reference,
    TextCall,
    View,
    Widening,
} from "../../tree/expression.js";
import {
    Extend,
    BeginScan,
    Scan,
    RequestItem,
    ReceiveItem,
    Wait,
    Round,
    Loop,
    Switch,
    type Condition,
    Assign,
    If,
    Park,
    Raise,
    ReleaseValue,
    Return,
    type Statement,
} from "../../tree/statement.js";
import type { Routine, Variable } from "../../tree/routine.js";

// A verified single definition dominates its reads. The C# block containing
// it must also contain all of them, including uses inserted for cleanup.
function read(last: mut<Map<uint32, uint32>>, index: uint32, value: Expression): void {
    if (is<Reference>(value)) {
        if (!value.constant) {
            last.set(value.slot, index);
        }
        for (const field of value.fields) {
            if (field.name === "variable" && field.index !== null) {
                last.set(field.index, index);
            }
        }
    } else if (is<Aggregate>(value)) {
        for (const item of value.items) {
            read(last, index, item);
        }
    } else if (is<Binary | NumericCall>(value)) {
        read(last, index, value.left);
        read(last, index, value.right);
    } else if (is<Cast | Negated>(value)) {
        read(last, index, value.value);
    } else if (is<ArmTest | Widening>(value)) {
        read(last, index, value.source);
    } else if (is<View | OptionalElement>(value)) {
        last.set(value.source, index);
    } else if (is<Environment>(value)) {
        for (const capture of value.captures) {
            last.set(capture.source, index);
        }
    } else if (is<Invoke | CollectionCall | TextCall | MachineUnit>(value)) {
        if (is<CollectionCall>(value) && value.slot !== null) {
            last.set(value.slot, index);
        }
        if (is<Invoke>(value) && value.callee !== null) {
            read(last, index, value.callee);
        }
        for (const arg of value.arguments) {
            read(last, index, arg);
        }
    }
}

export function uses(last: mut<Map<uint32, uint32>>, index: uint32, item: Statement): void {
    if (is<Assign>(item)) {
        // Count the binding itself. Even without a later read its producer
        // can call, mutate or throw. Only a slot absent from the tree is dead.
        if (item.target !== null) {
            read(last, index, item.target);
        }
        read(last, index, item.value);
    } else if (is<Extend>(item)) {
        read(last, index, item.prefix);
        read(last, index, item.held);
    } else if (is<If>(item) && !is<Condition>(item.test)) {
        read(last, index, item.test);
    } else if (is<Loop>(item) && item.test !== null) {
        read(last, index, item.test);
    } else if (is<Switch>(item)) {
        read(last, index, item.subject);
    } else if (is<ReleaseValue>(item)) {
        read(last, index, item.place);
    } else if (is<Park>(item) && item.item !== null) {
        read(last, index, item.item);
    } else if (is<Return>(item) && item.slot !== null) {
        last.set(item.slot, index);
    } else if (is<Raise>(item)) {
        last.set(item.slot, index);
    } else if (is<BeginScan | Scan>(item)) {
        last.set(item.source, index);
    } else if (is<RequestItem>(item)) {
        last.set(item.cursor, index);
    }
}

function local(row: Routine, slot: uint32): boolean {
    const variable: borrow<Variable> = row.slots[slot];
    if (variable.mode === "" || variable.captured) {
        return false;
    }
    for (const input of row.inputs) {
        if (input === slot) {
            return false;
        }
    }
    return true;
}

// The least enclosing block of all reads is inside the declaration
// block precisely when a CLR ref local is in scope at every use.
function encloses(row: Routine, block: uint32, at: uint32): boolean {
    let cursor = at;
    while (cursor !== block && cursor !== 0) {
        cursor = row.blocks[cursor].parent;
    }
    return cursor === block;
}

// These producers supply their own output representation and declaration.
export function producedSlot(item: Statement): uint32 | null {
    if (is<Scan | RequestItem | ReceiveItem | Round>(item)) {
        return item.result;
    }
    return is<Wait>(item) ? item.result : null;
}

export function places(access: SlotAccess, row: mut<Routine>): void {
    let homes = new Map<uint32, uint32>();
    let produced = new Set<uint32>();
    let split = new Set<uint32>();
    for (let block: uint32 = 0; block < row.blocks.len(); block += 1) {
        for (const i of row.blocks[block].nodes) {
            const item: borrow<Statement> = row.nodes[i];
            const output = producedSlot(item);
            if (output !== null) {
                produced.insert(output);
            }
            if (!is<Assign>(item) || !item.bind || item.target === null || item.target.constant) {
                continue;
            }
            const slot = item.target.slot;
            if (!local(row, slot) || row.omitted.contains(slot)) {
                continue;
            }
            if (homes.containsKey(slot)) {
                split.insert(slot);
            } else {
                homes.set(slot, block);
            }
        }
    }
    let seen = new Set<uint32>();
    for (let block: uint32 = 0; block < row.blocks.len(); block += 1) {
        let reads = new Map<uint32, uint32>();
        for (const i of row.blocks[block].nodes) {
            uses(reads, block, row.nodes[i]);
        }
        for (const entry of reads) {
            seen.insert(entry.key);
            const home = homes.get(entry.key);
            if (home !== null && !encloses(row, home, block)) {
                split.insert(entry.key);
            }
        }
    }
    for (let slot: uint32 = 0; slot < row.slots.len(); slot += 1) {
        if (!local(row, slot)) {
            continue;
        }
        const id = new Id<Slot>(slot);
        // A consumed projection can leave reads in the verified input even
        // though neither its binding nor its uses survive in the emitted body.
        if (!seen.contains(slot) && !produced.contains(slot) && !row.nativeSlots.contains(slot)) {
            row.omitted.insert(slot);
        }
        if (homes.containsKey(slot) && !split.contains(slot) && access.writes.at(id) === 1) {
            row.atBinding.insert(slot);
        }
    }
}
