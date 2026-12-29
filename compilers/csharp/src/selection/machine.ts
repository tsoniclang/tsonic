// Part 11. Record only facilities used by reached typed actions.
import {
    type MachineTarget,
    Storage,
    Interior,
    interiorOpen,
    Atomic,
    ListAction,
    SliceAction,
    ScalarUnit,
    scalarCharCode,
    ErrorAction,
    ReplaceValue,
} from "@core/operations/machine";
import { Id } from "@base/identity/id";
import { rowAt, rowCount } from "@platform/list";
import { rolePointer } from "@source/facts";
import { carrierWord } from "@types/rows/carrier";
import type { TypeRow } from "@types/rows/type-rows";
import type { Shapes } from "../layout/size.js";
import { type Refusal, unsupported, siteOf } from "@program/targets/refusal";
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
        if (interiorOpen.same(op.action)) {
            used.place = true;
        }
    } else if (is<Atomic>(op)) {
        used.words = true;
    } else if (is<ListAction>(op) || is<SliceAction>(op)) {
        used.collections = true;
    } else if (is<ScalarUnit>(op)) {
        if (!scalarCharCode.same(op.action)) {
            used.scalarUnits = true;
        }
    } else if (is<ErrorAction>(op)) {
        used.message = true;
    } else if (is<ReplaceValue>(op)) {
        used.place = true;
    }
}

// All RawAddress<T> values share the representation chosen for this output.
export function unsupportedWord(shapes: Shapes): Refusal | null {
    if (shapes.table.addressed.origin.isEmpty()) {
        return null;
    }
    for (let i: uint32 = 0; i < rowCount(shapes.selected.demand); i += 1) {
        const use = rowAt(shapes.selected.demand, i);
        const type = use.subject;
        if (use.reason !== "Type" || !is<Id<TypeRow>>(type)) {
            continue;
        }
        const carrier = shapes.program.types.carrier(type);
        if (carrier === null || !carrierWord.same(carrier.kind)) {
            continue;
        }
        const element = shapes.program.classLayout(carrier.element);
        if (element !== null && rolePointer.same(element.form.runtime)) {
            return unsupported(
                "CSHARP",
                "atomic Word of a pointer with a managed owner. Use a plain native address or synchronize access to the owner explicitly.",
                siteOf(shapes.program, use.origin),
            );
        }
    }
    return null;
}
