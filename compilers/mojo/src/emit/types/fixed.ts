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

import { Device, type SelectedBody } from "@program/targets/control/bodies";
import { is } from "@platform/core";
import {rowCount} from "@platform/list";

export function environment(link:Link,fixed:uint32):ClosureId|null{
 const device=link.layout.selected.body(fixed,new Device());
 const id=device.id;
 return is<Id<ClosureKey>>(id)&&rowCount(device.signature.captures)>0?id:null;
}

export function fixedCapture(link:mut<Link>,device:SelectedBody,position:uint32):Id<Type>{
 const slot=device.binding(rowAt(device.signature.captures,position));
 const inner=slot.supplier;
 if(inner===null){return deviceForm(link,slot.type);}
 const child=link.layout.selected.body(inner.invocation,new Device());
 return fixedForm(link,child);
}
// The binding selects the code. Only the values needed by that code belong in the environment.
export function fixedForm(link: mut<Link>, device: SelectedBody): Id<Type> {
 const fixed=device.number;
    const known = link.gpu.fixed.lookup(fixed, 0);
    if (known !== null) {
        return new Id<Type>(known);
    }
    const id = environment(link, fixed);
    if (id === null) {
        return link.plain(intrinsicBool);
    }
    let fields = new IdList<StructField>();
    let packed = false;
    for (let i: uint32 = 0; i < rowCount(device.signature.captures); i += 1) {
        const type=fixedCapture(link,device,i);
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
