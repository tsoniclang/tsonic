import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { Entry } from "@program/rows/boundary";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { type mut, type uint32 } from "@platform/core";
import { pointer } from "../../layout/loan.js";
import { placeText } from "../frame/link.js";
import { Boundary, Export, Gate } from "../../tree/item.js";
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
    const loan = !signature.content.owned() && pointer(forms.program, signature.result, signature.content);
    const waits = instance.form.waits && !instance.form.yields;
    const starts = waits || forms.layout.starts.body(entry.instance.position);
    const site = siteOf(forms.program, instance.origin);
    if (loan && (instance.form.waits || instance.form.yields)) return unsupported("RUST", "suspending loan boundary", site);
    const id = waits ? forms.program.types.argument(signature.result, 0) : signature.result;
    const release: uint32 = signature.content.owned() ? forms.layout.releasePolicy(id) : 0;
    let wrap = starts || loan || release !== 0;
    const result = contentType(tree, forms, id, signature.content, true);
    if (result === null) return unsupported("RUST", "public result type", site);
    const output = loan ? tied(result) : result;
    if (output === null) return unsupported("RUST", "public dynamic loan", site);
    let linked = zeros(signature.inputs.count);
    const origins = forms.program.types.binding(signature.origins);
    if (loan && origins.count() === 0) return unsupported("RUST", "public result without an input origin", site);
    for (let i: uint32 = 0; loan && i < origins.count(); i += 1) {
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
        if (input.content.owned() && forms.layout.releasing.has(input.type)) {
            const payload = tree.types.add(exposed);
            inputs.append(tree.types.add(new Type("tsonic_runtime::Owned", payload, null, null)));
            wrap = true;
        } else inputs.append(tree.types.add(exposed));
    }
    if (!wrap) return new Export(module, name, alias, null);
    const run = tree.types.run(inputs);
    const gate = new Gate(starts ? placeText(forms.program, instance.origin) : null, waits, loan, release);
    const boundary = new Boundary(run, output, signature.content.mutable(), !instance.form.yields && instance.code.facts.fails, gate);
    return new Export(module, name, alias, boundary);
}
