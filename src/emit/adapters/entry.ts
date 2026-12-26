import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { Entry } from "@program/rows/boundary";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { type mut, type uint32 } from "@platform/core";
import { pointer } from "../../layout/loan.js";
import { Boundary, Export } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { moduleName } from "../../selection/modules.js";
import { functionName } from "../../selection/names.js";
import { contentType, type Forms } from "../types/typing.js";

// Only the parameters in the result contract share the lifetime of the
// returned reference. A scalar read passed by value has no reference.
function tied(type: Type): Type | null {
    if (type.name === "&") return new Type("&'a", type.inner, null, null);
    if (type.name === "&mut") return new Type("&'a mut", type.inner, null, null);
    return null;
}

export function entryPoint(tree: mut<Tree>, forms: Forms, entry: Entry, alias: string): Export | Refusal {
    const instance = forms.program.rows.instances.at(entry.instance);
    const module = moduleName(instance.module);
    const name = functionName(entry.instance);
    const signature = instance.signature;
    if (signature.content.owned() || !pointer(forms.program, signature.result, signature.content)) {
        return new Export(module, name, alias, null);
    }
    const site = siteOf(forms.program, instance.origin);
    if (instance.form.waits || instance.form.yields) return unsupported("RUST", "suspending loan boundary", site);
    const result = contentType(tree, forms, signature.result, signature.content, true);
    if (result === null) return unsupported("RUST", "public result type", site);
    const output = tied(result);
    if (output === null) return unsupported("RUST", "public dynamic loan", site);
    let linked = zeros(signature.inputs.count);
    const origins = forms.program.types.binding(signature.origins);
    if (origins.count() === 0) return unsupported("RUST", "public result without an input origin", site);
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const origin = origins.at(i);
        const parameter = origin.parameter;
        const offset: uint32 = signature.receiver ? 1 : 0;
        const at: uint32 = parameter === null ? 0 : parameter + offset;
        if (origin.carried || at >= signature.inputs.count) return unsupported("RUST", "public carried loan", site);
        linked.replace(at, 1);
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "public input type", site);
        const exposed = linked.at(i) === 0 ? type : tied(type);
        if (exposed === null) return unsupported("RUST", "public loan from an erased input", site);
        inputs.append(tree.types.add(exposed));
    }
    const run = tree.types.run(inputs);
    const boundary = new Boundary(run, output, signature.content.mutable(), instance.code.facts.fails);
    return new Export(module, name, alias, boundary);
}
