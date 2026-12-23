import { BuiltInTarget, type Call } from "../core/call.js";
import type { Verified } from "../core/verified.js";
import { domainUInt32 } from "../names/standard.js";
import { NumericBits } from "../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../platform/core.js";
import { hasEntries, insideAt } from "../types/domains.js";
import { passing } from "../types/keys.js";
import { type BuiltIn, builtClear, builtCount, builtExclude, builtFirst, builtFollowing, builtFound, builtGet, builtInclude, builtMap,
    builtPut, builtReplace, builtReserve, builtSet, builtTake, familyMap } from "../types/operations.js";
import type { TypeId } from "../types/type-rows.js";
import { Scalar, truth } from "../types/value.js";
import type { Account } from "./account.js";
import { Discarding, Draining, Installing, Shrinking } from "./activity.js";
import { copyOf, isUnion, zeroOf } from "./constants.js";
import { location, objectAt } from "./lists.js";
import { give, lentConstant, present, Spot, take } from "./location.js";
import type { Machine } from "./machine.js";
import type { Source } from "./source.js";
import { Cell, CellPlace, emptyCell, EntryValue, type ObjectId, plainCell, placeOf, type Value } from "./value.js";

// Whether the call is an operation of a map, a set or an entry.
export function ofMap(source: Source, call: Call): boolean {
    const target = call.target;
    if (!is<BuiltInTarget>(target)) return false;
    return target.operation.family.same(familyMap) || hasEntries(source.types().kind(target.type));
}

// One operation of a map or a set. It is complete afterwards, except if values have to be released first.
class MapCall {
    private readonly code: borrow<Verified, code>;
    private readonly call: Call;
    private readonly operation: BuiltIn;
    private readonly type: TypeId;

    constructor(code: Verified, call: Call) {
        const target = call.target;
        if (!is<BuiltInTarget>(target)) throw new Error("Expected an operation of a map");
        this.code = code;
        this.call = call;
        this.operation = target.operation;
        this.type = target.type;
    }

    // Null if the account does not have enough.
    private input(machine: mut<Machine>, source: Source, account: mut<Account>, position: uint32): Cell | null {
        const taken = this.code.body.rows.taken.at(this.code.body.rows.pool.at(this.call.inputs, position));
        return take(machine, source, account, this.code, taken);
    }

    private result(machine: mut<Machine>, value: Value): void { this.answer(machine, plainCell(value)); }

    private answer(machine: mut<Machine>, cell: Cell): void {
        const slot = this.call.result;
        if (slot === null) throw new Error("The operation has no result");
        give(machine, slot, cell);
    }

    // The key of the second input, which can be a loan.
    private key(machine: mut<Machine>, source: Source, account: mut<Account>): Value | null {
        const taken = this.code.body.rows.taken.at(this.code.body.rows.pool.at(this.call.inputs, 1));
        const mode = passing(source.types(), this.operation, this.type, 1);
        const given = lentConstant(taken, mode) ?? take(machine, source, account, this.code, taken);
        if (given === null) return null;
        const place = placeOf(given.value);
        if (place === null) return given.value;
        const cell = present(machine, source, new Spot(place, given.arm), source.types().argument(this.type, 0));
        return cell === null ? null : cell.value;
    }

    // The value inside, or `null`, as the result has it.
    private optional(machine: mut<Machine>, source: Source, cell: Cell | null): void {
        const slot = this.call.result;
        if (slot === null) throw new Error("The operation has no result");
        const inside = source.types().argument(this.type, 1);
        if (cell !== null) {
            give(machine, slot, isUnion(source.types(), inside) ? cell : new Cell(cell.value, inside));
            return;
        }
        const nothing = zeroOf(source.types(), this.code.body.rows.slots.at(slot).type);
        if (nothing === null) throw new Error("Expected a type with null");
        give(machine, slot, nothing);
    }

    private get(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): void {
        const key = this.key(machine, source, account);
        if (key === null) return;
        const at = machine.memory.entries.find(map, key);
        if (at === null) {
            this.optional(machine, source, null);
            return;
        }
        const known = present(machine, source, new Spot(new CellPlace(map, at), null), source.types().argument(this.type, 1));
        const copy = known === null ? null : copyOf(machine.memory, account, known);
        if (copy !== null) this.optional(machine, source, copy);
    }

    private append(machine: mut<Machine>, account: mut<Account>, map: ObjectId, key: Value, value: Cell): void {
        if (!account.takeElements(2)) return;
        const position = machine.memory.count(map);
        const keys = machine.memory.keysOf(map);
        machine.memory.push(map, value);
        machine.memory.push(keys, plainCell(key));
        machine.memory.entries.add(map, key, position);
    }

    // False if the operation goes on with the release of the old value.
    private put(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): boolean {
        const key = this.key(machine, source, account);
        const value = this.input(machine, source, account, 2);
        if (key === null || value === null) return true;
        const at = machine.memory.entries.find(map, key);
        const replacing = this.operation.same(builtReplace);
        if (at === null) {
            this.append(machine, account, map, key, value);
            if (replacing) this.optional(machine, source, null);
            return true;
        }
        const place = new CellPlace(map, at);
        if (replacing) {
            const old = machine.memory.read(map, at);
            this.optional(machine, source, old);
            machine.memory.write(map, at, value);
            return true;
        }
        const operation = machine.current;
        if (operation === null) throw new Error("No operation is open");
        machine.push(new Draining(null, new Installing(operation, place, value), null));
        machine.push(new Discarding(place, source.types().argument(this.type, 1), 0));
        return false;
    }

    // Takes the entry out. Its place stays empty.
    private take(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): void {
        const key = this.key(machine, source, account);
        if (key === null) return;
        const at = machine.memory.entries.find(map, key);
        const cell = at === null ? null : machine.memory.read(map, at);
        if (at !== null) {
            const keys = machine.memory.keysOf(map);
            machine.memory.entries.remove(map, key);
            machine.memory.write(map, at, emptyCell);
            machine.memory.write(keys, at, emptyCell);
        }
        if (this.operation.same(builtTake)) this.optional(machine, source, cell);
        else this.result(machine, truth(cell !== null));
    }

    private include(machine: mut<Machine>, source: Source, account: mut<Account>, set: ObjectId): void {
        const key = this.key(machine, source, account);
        if (key === null) return;
        const fresh = machine.memory.entries.find(set, key) === null;
        if (fresh) this.append(machine, account, set, key, plainCell(truth(true)));
        this.result(machine, truth(fresh));
    }

    // No key can be found any more. The values follow, the last one first.
    private clear(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): void {
        const operation = machine.current;
        const at = insideAt(source.types().kind(this.type));
        if (operation === null || at === null) throw new Error("No operation is open");
        const keys = machine.memory.keysOf(map);
        for (let left = machine.memory.count(keys); left > 0; left -= 1) {
            if (!account.takeSteps(1)) return;
            const key = machine.memory.remove(keys, left - 1).value;
            if (key !== null) machine.memory.entries.remove(map, key);
        }
        const inside = source.types().argument(this.type, at);
        machine.push(new Draining(null, new Shrinking(operation, map, inside, 0), null));
    }

    // The first entry from this position on.
    private walk(machine: mut<Machine>, account: mut<Account>, map: ObjectId, from: uint32): void {
        const count = machine.memory.count(map);
        let position = from;
        while (position < count && machine.memory.gap(map, position)) {
            if (!account.takeSteps(1)) return;
            position += 1;
        }
        this.result(machine, new EntryValue(position < count ? position : null));
    }

    private entry(machine: mut<Machine>, source: Source, account: mut<Account>, input: uint32): uint32 | null {
        const cell = this.input(machine, source, account, input);
        const value = cell === null ? null : cell.value;
        if (!is<EntryValue>(value)) throw new Error("Expected an entry");
        return value.position;
    }

    // False if releases have to come first.
    run(machine: mut<Machine>, source: Source, account: mut<Account>): boolean {
        const operation = this.operation;
        if (operation.same(builtMap) || operation.same(builtSet)) {
            if (!account.takeObject(0)) return true;
            const made = machine.memory.book();
            this.result(machine, made);
            return true;
        }
        if (operation.same(builtFound)) {
            const entry = this.entry(machine, source, account, 0);
            this.result(machine, truth(entry !== null));
            return true;
        }
        const receiver = this.input(machine, source, account, 0);
        if (receiver === null) return true;
        const map = objectAt(machine, location(receiver));
        if (operation.same(builtCount)) {
            const count = machine.memory.entries.count(map);
            this.result(machine, Scalar.number(domainUInt32, new NumericBits(0, count)));
        } else if (operation.same(builtGet)) this.get(machine, source, account, map);
        else if (operation.same(builtPut) || operation.same(builtReplace)) return this.put(machine, source, account, map);
        else if (operation.same(builtTake) || operation.same(builtExclude)) this.take(machine, source, account, map);
        else if (operation.same(builtInclude)) this.include(machine, source, account, map);
        else if (operation.same(builtFirst)) this.walk(machine, account, map, 0);
        else if (operation.same(builtFollowing)) {
            const entry = this.entry(machine, source, account, 1);
            if (entry === null) throw new Error("Expected an entry");
            this.walk(machine, account, map, entry + 1);
        } else if (operation.same(builtClear)) {
            this.clear(machine, source, account, map);
            return false;
        } else if (!operation.same(builtReserve)) throw new Error("Unknown operation of a map");
        return true;
    }
}

export function enter(machine: mut<Machine>, source: Source, account: mut<Account>, code: Verified, call: Call): void {
    if (new MapCall(code, call).run(machine, source, account)) machine.advance(source);
}
