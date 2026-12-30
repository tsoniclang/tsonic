import { DeviceCapture } from "@program/targets/selection/demand";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ClosureId, ClosureKey } from "@core/storage/key";
import { type mut, type uint32, is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Binding } from "../../tree/binding.js";
import { intrinsicBool } from "../../tree/intrinsic.js";
import { copyBits, copyWritten, type Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import type { Type } from "../../tree/type.js";
import type { Link } from "../frame/link.js";
import { deviceForm } from "./device.js";
import { captureName } from "./environment.js";
import { Device } from "@program/targets/control/bodies";

export function environment(link: Link, fixed: uint32): ClosureId | null {
    const device = link.layout.selected.body(fixed, new Device());
    const id = device.id;
    return is<Id<ClosureKey>>(id) && rowCount(device.signature.captures) > 0 ? id : null;
}

export function capture(link: Link, device: uint32, position: uint32): DeviceCapture {
    const body = link.layout.selected.body(device, new Device());
    const slot = body.binding(rowAt(body.signature.captures, position));
    const supplier = slot.supplier;
    return new DeviceCapture(slot.type, slot.mode, supplier === null ? null : supplier.layout);
}
export function fixedCapture(link: mut<Link>, device: uint32, position: uint32): Id<Type> {
    const field = capture(link, device, position);
    return fieldType(link, field);
}
function fieldType(link: mut<Link>, field: DeviceCapture): Id<Type> {
    const layout = field.layout;
    return layout === null ? deviceForm(link, field.type) : fixedLayout(link, layout);
}
export function fixedForm(link: mut<Link>, device: uint32): Id<Type> {
    const body = link.layout.selected.body(device, new Device());
    const count = rowCount(body.signature.captures);
    return form(link, device, count, true);
}
export function fixedLayout(link: mut<Link>, layout: uint32): Id<Type> {
    const count = rowCount(rowAt(link.layout.selected.facts.kernels.environments, layout).fields);
    return form(link, layout, count, false);
}
function form(link: mut<Link>, fixed: uint32, count: uint32, invoked: boolean): Id<Type> {
    const key: uint32 = invoked ? 1 : 0;
    const known = link.gpu.fixed.lookup(fixed, key);
    if (known !== null) {
        return new Id<Type>(known);
    }
    if (count === 0) {
        return link.plain(intrinsicBool);
    }
    let fields = new IdList<StructField>();
    let packed = false;
    for (let i: uint32 = 0; i < count; i += 1) {
        const field = invoked
            ? capture(link, fixed, i)
            : rowAt(rowAt(link.layout.selected.facts.kernels.environments, fixed).fields, i);
        const type = fieldType(link, field);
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
    link.gpu.fixed.insert(fixed, key, result.position);
    return result;
}
