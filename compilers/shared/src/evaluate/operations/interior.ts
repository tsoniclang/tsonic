import type { Verified } from "../../core/bodies/verified.js";
// LLD S4, part 26 §2. All three loans project the same backing cell.
import { interiorEnclose, type InteriorMethod, interiorOpen } from "../../core/operations/machine.js";
import { type borrow, type mut } from "../../platform/core.js";
import { carrierUnsafeCell } from "../../types/rows/carrier.js";
import type { Account } from "../state/account.js";
import { give, type Instruction, inputOf, resultOf, take } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Allocation } from "../state/memory.js";
import type { Escaped } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { CellPlace, emptyCell, plainCell } from "../state/value.js";
import { carrierInput, violation } from "./storage.js";

export function interior(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    action: InteriorMethod,
): Escaped | null {
    const code: borrow<Verified> = site.code;
    const call = site.call;
    const result = resultOf(call);
    if (interiorEnclose.same(action)) {
        const cell = take(machine, source, account, code, inputOf(code, call, 0));
        if (cell === null || !account.takeObject(1)) {
            return null;
        }
        const box = machine.memory.allocate(1, new Allocation(site.type, carrierUnsafeCell, false));
        machine.memory.write(box, 0, cell);
        give(machine, result, plainCell(box));
    } else {
        const box = carrierInput(machine, code, call, 0);
        const cell = machine.memory.read(box, 0);
        if (cell.value === null) {
            return violation(machine, source, "The interior cell was already opened");
        }
        if (interiorOpen.same(action)) {
            machine.memory.write(box, 0, emptyCell);
            machine.memory.retire(box);
            give(machine, result, cell);
        } else {
            give(machine, result, plainCell(new CellPlace(box, 0)));
        }
    }
    machine.advance(source);
    return null;
}
