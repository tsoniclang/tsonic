// LLD S4 and S6. This evaluator has one execution thread. The checked
// operation already carries the two orders. Neither is an input.
import type { Verified } from "../../core/bodies/verified.js";
import type { Call } from "../../core/operations/call.js";
import { type Atomic, CompareExchange, FetchAdd, Init, Load, Store } from "../../core/operations/machine.js";
import { Error, is, type borrow, type mut, type uint32 } from "../../platform/core.js";
import { addWide, unsignedWide, wideBits, wideInteger } from "../../platform/wide.js";
import { widthOf } from "../../types/domains/numbers.js";
import { Scalar } from "../../types/domains/value.js";
import type { Account } from "../state/account.js";
import { give, type Instruction, inputOf, resultOf, takeFlat } from "../state/location.js";
import type { Machine } from "../state/machine.js";
import { Prohibited } from "../state/outcome.js";
import type { Source } from "../state/source.js";
import { plainCell } from "../state/value.js";
import { carrierInput } from "./storage.js";

function input(machine: mut<Machine>, source: Source, code: Verified, call: Call, i: uint32): Scalar | null {
    const value = takeFlat(machine, source, code, inputOf(code, call, i));
    return is<Scalar>(value) ? value : null;
}

export function wrappingSum(before: Scalar, delta: Scalar): Scalar {
    const domain = before.kind.domain();
    if (domain === null) {
        throw new Error("Expected an integer word");
    }
    const sum = addWide(wideInteger(before.bits), wideInteger(delta.bits));
    return Scalar.number(domain, wideBits(unsignedWide(sum, widthOf(domain))));
}

export function atomic(
    machine: mut<Machine>,
    source: Source,
    account: mut<Account>,
    site: Instruction,
    operation: Atomic,
): Prohibited | null {
    const code: borrow<Verified> = site.code;
    const call = site.call;
    const action = operation.action;
    if (is<Init>(action)) {
        const value = input(machine, source, code, call, 0);
        if (value === null) {
            return new Prohibited(machine.keepTrail(source), false, null);
        }
        if (!account.takeObject(1)) {
            return null;
        }
        const word = machine.memory.make(1);
        machine.memory.write(word, 0, plainCell(value));
        give(machine, resultOf(call), plainCell(word));
        machine.advance(source);
        return null;
    }
    const word = carrierInput(machine, code, call, 0);
    const before = machine.memory.read(word, 0).value;
    if (!is<Scalar>(before)) {
        throw new Error("Expected an initialized word");
    }
    if (!is<Load>(action)) {
        const value = input(machine, source, code, call, 1);
        if (value === null) {
            return new Prohibited(machine.keepTrail(source), false, null);
        }
        if (is<CompareExchange>(action)) {
            const desired = input(machine, source, code, call, 2);
            if (desired === null) {
                return new Prohibited(machine.keepTrail(source), false, null);
            }
            if (before.bits.same(value.bits)) {
                machine.memory.write(word, 0, plainCell(desired));
            }
        } else {
            const next = is<FetchAdd>(action) ? wrappingSum(before, value) : value;
            machine.memory.write(word, 0, plainCell(next));
        }
    }
    if (!is<Store>(action)) {
        give(machine, resultOf(call), plainCell(before));
    }
    machine.advance(source);
    return null;
}
