import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Body } from "@core/bodies/body";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import type { Slot, SlotId } from "@core/storage/slot";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { copyBits, copyWritten, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { deviceForm } from "./device.js";
import { captureCount, captureName, captureSlot } from "./environment.js";

export function environment(program: Program, fixed: uint32): ClosureId | null {
    const fn = rowAt(program.kernels.functions, fixed);
    if (fn.build === null) {
        return null;
    }
    const id = new Id<ClosureKey>(fn.body - program.instances());
    return captureCount(program, id) === 0 ? null : id;
}

export function nested(program: Program, fixed: uint32, id: ClosureId, i: uint32): uint32 | null {
    const body: borrow<Body> = program.closure(id).code.body;
    const slot = body.at<Slot>(body.captures, i);
    const fn = rowAt(program.kernels.functions, fixed);
    return program.kernels.fixed(fn.bindings, slot);
}

// The binding selects the code. Only the values needed by that code belong in the environment.
export function fixedForm(link: mut<Link>, fixed: uint32): Id<Type> {
    const known = link.gpu.fixed.lookup(fixed, 0);
    if (known !== null) {
        return new Id<Type>(known);
    }
    const id = environment(link.program, fixed);
    if (id === null) {
        return link.plain(intrinsicBool);
    }
    let fields = new IdList<StructField>();
    let packed = false;
    for (let i: uint32 = 0; i < captureCount(link.program, id); i += 1) {
        const slot: Slot = captureSlot(link.program, id, i);
        const inner = nested(link.program, fixed, id, i);
        const type = inner === null ? deviceForm(link, slot.type) : fixedForm(link, inner);
        if (link.gpu.needsPacking(type.position)) {
            packed = true;
        }
        fields.append(link.tree.fields.add(new StructField(captureName(i), type)));
    }
    const binding = link.tree.bindings.add(new Binding("DeviceEnvironment"));
    const form = new StructForm(false, false, packed ? copyWritten : copyBits, null, null);
    const data = link.tree.fields.run(fields);
    const methods = link.tree.methods.run(new IdList<Method>());
    link.item(new StructItem(binding, form, data, methods, null));
    const result = link.plain(binding);
    if (packed) {
        link.gpu.markPacked(result.position);
    }
    link.gpu.fixed.insert(fixed, 0, result.position);
    return result;
}

export function fixedSlot(link: mut<Link>, slot: SlotId): Id<Type> | null {
    const index = link.gpu.device;
    if (index === null) {
        return null;
    }
    const fixed = rowAt(link.program.kernels.devices, index).values.lookup(slot.position, 0);
    return fixed === null ? null : fixedForm(link, fixed);
}
