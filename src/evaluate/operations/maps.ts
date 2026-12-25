import type { BuiltInTarget, Call } from "../../core/operations/call.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { type borrow, Error, is, type mut, type uint32 } from "../../platform/core.js";
import { insideAt } from "../../types/domains/domains.js";
import { type BuiltIn, builtClear, builtCount, builtExclude, builtFirst, builtFollowing, builtFound, builtGet, builtInclude, builtMap,
    builtPut, builtReplace, builtReserve, builtSet, builtTake } from "../../types/builtins/operations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar, truth } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { Discarding, Draining, Installing, Shrinking } from "../state/activity.js";
import { isUnion, zeroOf } from "../state/constants.js";
import { location, objectAt } from "./lists.js";
import { copyAt, give, Spot, take, takeFlat, takeLoan, inputOf, resultOf } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import type { Source } from "../state/source.js";
import { Cell, CellPlace, emptyCell, EntryValue, type ObjectId, plainCell, type Value } from "../state/value.js";

// One operation of a map or a set. It is complete afterwards, except if values have to be released first.
export class MapCall {
    private readonly id: OperationId;
    private readonly code: borrow<Verified, code>;
    private readonly call: Call;
    private readonly operation: BuiltIn;
    private readonly type: TypeId;

    constructor(code: Verified, call: Call, target: BuiltInTarget, id: OperationId) {
        this.id = id;
        this.code = code;
        this.call = call;
        this.operation = target.operation;
        this.type = target.type;
    }

    private result(machine: mut<Machine>, value: Value): void { give(machine, resultOf(this.call), plainCell(value)); }

    // A text key can be lent. All key types have a value without parts.
    private key(machine: mut<Machine>, source: Source): Value {
        return takeFlat(machine, source, this.code, inputOf(this.code, this.call, 1));
    }

    // The value inside, or `null`, as the result has it.
    private optional(machine: mut<Machine>, source: Source, cell: Cell | null): void {
        const slot = resultOf(this.call);
        const inside = source.types().argument(this.type, 1);
        if (cell !== null) {
            give(machine, slot, isUnion(source.types(), inside) ? cell : new Cell(cell.value, inside));
            return;
        }
        // The result types of get, replace and remove all include null.
        const nothing = zeroOf(source.types(), this.code.body.rows.slots.at(slot).type);
        if (nothing === null) throw new Error("Expected a type with null");
        give(machine, slot, nothing);
    }

    private get(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): void {
        const key = this.key(machine, source);
        const at = machine.memory.entries.find(map, key);
        if (at === null) {
            this.optional(machine, source, null);
            return;
        }
        const spot = new Spot(new CellPlace(map, at), null);
        const copy = copyAt(machine, source, account, spot, source.types().argument(this.type, 1));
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
        const key = this.key(machine, source);
        const value = take(machine, source, account, this.code, inputOf(this.code, this.call, 2));
        if (value === null) return true;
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
        machine.push(new Draining(null, new Installing(this.id, place, value), null));
        machine.push(new Discarding(place, source.types().argument(this.type, 1), 0));
        return false;
    }

    // Takes the entry out. Its place stays empty.
    private take(machine: mut<Machine>, source: Source, map: ObjectId): void {
        const key = this.key(machine, source);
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
        const key = this.key(machine, source);
        const fresh = machine.memory.entries.find(set, key) === null;
        if (fresh) this.append(machine, account, set, key, plainCell(truth(true)));
        this.result(machine, truth(fresh));
    }

    // No key can be found any more. The values follow, the last one first.
    private clear(machine: mut<Machine>, source: Source, account: mut<Account>, map: ObjectId): void {
        const at = insideAt(source.types().kind(this.type));
        // The loop directs clear here only for a map or set. Both have a stored element type.
        if (at === null) throw new Error("Expected a map or set");
        const keys = machine.memory.keysOf(map);
        for (let left = machine.memory.count(keys); left > 0; left -= 1) {
            if (!account.takeSteps(1)) return;
            const key = machine.memory.remove(keys, left - 1).value;
            if (key !== null) machine.memory.entries.remove(map, key);
        }
        const inside = source.types().argument(this.type, at);
        machine.push(new Draining(null, new Shrinking(this.id, map, inside, 0), null));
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

    private entry(machine: mut<Machine>, source: Source, input: uint32): uint32 | null {
        // Lowering passes the entry of the same iteration to found and following.
        const value = takeFlat(machine, source, this.code, inputOf(this.code, this.call, input));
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
            const entry = this.entry(machine, source, 0);
            this.result(machine, truth(entry !== null));
            return true;
        }
        const receiver = takeLoan(machine, this.code, inputOf(this.code, this.call, 0));
        const map = objectAt(machine, location(receiver));
        if (operation.same(builtCount)) {
            const count = machine.memory.entries.count(map);
            this.result(machine, Scalar.number(domainUInt32, new NumericBits(0, count)));
        } else if (operation.same(builtGet)) this.get(machine, source, account, map);
        else if (operation.same(builtPut) || operation.same(builtReplace)) return this.put(machine, source, account, map);
        else if (operation.same(builtTake) || operation.same(builtExclude)) this.take(machine, source, map);
        else if (operation.same(builtInclude)) this.include(machine, source, account, map);
        else if (operation.same(builtFirst)) this.walk(machine, account, map, 0);
        else if (operation.same(builtFollowing)) {
            const entry = this.entry(machine, source, 1);
            // The loop runs following only on the arm where found was true.
            if (entry === null) throw new Error("Expected an entry");
            this.walk(machine, account, map, entry + 1);
        } else if (operation.same(builtClear)) {
            this.clear(machine, source, account, map);
            return false;
        } else {
            // Reserve evaluates its count, but the interpreter charges when entries are added.
            if (!operation.same(builtReserve)) throw new Error("Unknown operation of a map");
            takeFlat(machine, source, this.code, inputOf(this.code, this.call, 1));
        }
        return true;
    }
}
