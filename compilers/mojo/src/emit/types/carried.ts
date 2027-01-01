import { Link } from "../frame/link.js";
import { Id } from "@base/identity/id";
import { InstanceKey } from "@core/storage/key";
import { borrow } from "@platform/core";
import { Signature } from "@program/targets/control/bodies";
import { Host } from "@program/targets/control/bodies";
import { uint32 } from "@platform/core";
import { SelectedBody } from "@program/targets/control/bodies";
import { BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import { ConstructorBody } from "@program/targets/control/bodies";
import { rowAt } from "@platform/list";
// The origins that the inputs of a routine bring along.
import { interfaceLoan } from "./typing.js";

// Whether an input of the constructor gives the object its origins, so that a call infers them.
export function infersOrigins(link: Link, id: Id<InstanceKey>): boolean {
    const signature: borrow<Signature> = link.layout.selected.body(id.position, new Host()).signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        if (row.parameter !== null && (row.carried || row.fieldCount() !== 0)) {
            return true;
        }
    }
    return false;
}

// Whether the input is a record or an interface value whose loans go into the object.
export function carriedInput(link: Link, body: SelectedBody, id: BindingRef): boolean {
    if (!is<ConstructorBody>(body.form) || link.inDevice()) {
        return false;
    }
    const input = body.binding(id);
    const view = interfaceLoan(link, input.type, input.mode);
    const signature: borrow<Signature> = body.signature;
    const origins = link.program.types.binding(signature.result.origins);
    for (let index: uint32 = 0; index < origins.count(); index += 1) {
        const row = origins.at(index);
        const position = row.parameter;
        if (position === null || rowAt(signature.parameters, position).position !== id.position) {
            continue;
        }
        if (row.carried || (view && row.fieldCount() !== 0)) {
            return true;
        }
    }
    return false;
}
