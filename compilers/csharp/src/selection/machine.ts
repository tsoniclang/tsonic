// Part 11. Record only facilities used by reached typed actions.
import {
    type MachineTarget,
    Storage,
    Interior,
    Open,
    Atomic,
    ListAction,
    SliceAction,
    ScalarUnit,
    CharCode,
    ErrorAction,
    ReplaceValue,
} from "@core/operations/machine";
import type { Runtime } from "../runtime/catalog.js";

export function requireMachine(used: mut<Runtime>, target: MachineTarget, kept: boolean): void {
    const op = target.operation;
    if (is<Storage>(op)) {
        used.blocks = true;
        if (kept) {
            used.addresses = true;
        }
    } else if (is<Interior>(op)) {
        used.interiors = true;
        if (kept) {
            used.addresses = true;
        }
        if (is<Open>(op.action)) {
            used.place = true;
        }
    } else if (is<Atomic>(op)) {
        used.words = true;
    } else if (is<ListAction>(op) || is<SliceAction>(op)) {
        used.collections = true;
    } else if (is<ScalarUnit>(op)) {
        if (!is<CharCode>(op.action)) {
            used.scalarUnits = true;
        }
    } else if (is<ErrorAction>(op)) {
        used.message = true;
    } else if (is<ReplaceValue>(op)) {
        used.place = true;
    }
}
