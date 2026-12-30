import type { ClassLayout } from "@core/storage/layout";
import type { TypeId } from "@types/rows/type-rows";
import { type ThreadCapability, sendable, shareable } from "@names/declarations/standard";
import { ThreadCondition, ThreadImplementation } from "../../tree/item.js";
import { siteOf } from "@program/targets/refusal";
import { IdList } from "@base/identity/list";
import { placeText } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { type Forms, valueType } from "./typing.js";

// Shared grants the capability to the closed type. The class answers for its
// fields and methods. Both must hold, and Rust checks the conditions again.
function granted(forms: Forms, type: TypeId, capability: ThreadCapability): boolean {
    return capability.send ? forms.program.sendable(type) : forms.program.shareable(type);
}

function implementation(
    tree: mut<Tree>,
    forms: Forms,
    layout: ClassLayout,
    capability: ThreadCapability,
    lifetimes: uint32,
): boolean {
    const type = layout.type;
    const promise = forms.program.threadPromise(type, capability);
    if (promise === null || !granted(forms, type, capability)) {
        return true;
    }
    let conditions = new IdList<ThreadCondition>();
    for (let i: uint32 = 0; i < promise.count(); i += 1) {
        const argument = forms.program.types.argument(type, promise.parameter(i));
        const value = valueType(tree, forms, argument);
        if (value === null) {
            return false;
        }
        const condition = new ThreadCondition(tree.types.add(value), promise.capability(i).send);
        conditions.append(tree.conditions.add(condition));
    }
    const place = placeText(forms.program, siteOf(forms.program, layout.origin));
    const name = forms.layout.structs.name(type);
    const run = tree.conditions.run(conditions);
    tree.items.add(new ThreadImplementation(name, capability.send, lifetimes, run, place));
    return true;
}

export function threadPromises(tree: mut<Tree>, forms: Forms, type: TypeId, lifetimes: uint32): boolean {
    const layout = forms.program.classLayout(type);
    if (layout === null || layout.form.external !== null) {
        return true;
    }
    return (
        implementation(tree, forms, layout, sendable, lifetimes) &&
        implementation(tree, forms, layout, shareable, lifetimes)
    );
}
