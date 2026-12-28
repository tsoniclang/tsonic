import { IdList } from "@base/identity/list";
import type { mut, uint32 } from "@platform/core";
import { readPassing, mutablePassing, ownedPassing, type TypeId } from "@types/rows/type-rows";
import { lends } from "../../layout/loan.js";
import { arrowName } from "../../selection/names.js";
import { Arrow } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import { contentType, type Forms } from "./typing.js";

export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId): boolean {
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < forms.program.types.parameterCount(id); i += 1) {
        const input = forms.program.types.parameterType(id, i);
        const access = forms.program.types.parameterAccess(id, i);
        const type = contentType(tree, forms, input, access, !lends(forms.program.types.resultBinding(id), false, i));
        if (type === null) return false;
        inputs.append(tree.types.add(type));
    }
    const access = forms.program.types.resultBinding(id).access;
    const mode = access.read() ? readPassing : access.mutable() ? mutablePassing : ownedPassing;
    const result = contentType(tree, forms, forms.program.types.resultType(id), mode, false);
    if (result === null) return false;
    const run = tree.types.run(inputs);
    tree.items.add(new Arrow(arrowName(id), run, result, forms.layout.plainArrow(forms.program, id)));
    return true;
}
