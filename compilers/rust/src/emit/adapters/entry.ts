import type { Selection } from "@program/targets/selection/selection";
import { bodyExecutor, executorReference } from "../../machine/driver.js";
import { internal } from "../../selection/diagnostic.js";
import { optionalLoan } from "./conversion.js";
import { kindInterface, kindSlice, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { readPassing } from "@types/rows/type-rows";
import { absence } from "../../layout/union.js";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { Entry } from "@program/rows/boundary";
import { siteOf, type Refusal } from "@program/targets/refusal";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { scalarType } from "../../layout/shape.js";
import { callerLoan, pointer, originIndex } from "../../layout/loan.js";
import { placeText } from "../frame/link.js";
import { Boundary, Export, Gate } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import { Type } from "../../tree/type.js";
import { contentType, type Forms } from "../types/typing.js";

// Only the parameters in the result contract share the lifetime of the
// returned reference. A scalar read passed by value has no reference.
function tied(type: Type): Type | null {
    if (type.name === "&") {
        return new Type("&'a", type.inner, null, null);
    }
    if (type.name === "&mut") {
        return new Type("&'a mut", type.inner, null, null);
    }
    return null;
}

// A public aggregate can be consumed, inspected or changed without returning
// any of its loans. Keep the lifetime wrapper in each signature.
function aggregate(tree: mut<Tree>, type: Type, link: uint32, planned: boolean): Type | null {
    const value = type.inner;
    const byRef = type.name === "&" || type.name === "&mut";
    if (byRef && value === null) {
        return null;
    }
    const inner = byRef && value !== null ? value : tree.types.add(type);
    const owner = planned ? tree.types.add(new Type("tsonic_runtime::Owned", inner, null, null)) : inner;
    if (byRef) {
        const binding = tree.types.add(new Type("borrowed-local", owner, null, null));
        const ref = new Type(type.name, binding, null, null);
        return link === 0 ? ref : tied(ref);
    }
    if (link === 1) {
        return null;
    }
    return new Type(link === 0 ? "borrowed-local" : "tsonic_runtime::Borrowed", owner, null, null);
}

function expose(tree: mut<Tree>, type: Type, link: uint32, planned: boolean): Type | null {
    if (optionalLoan(tree, type)) {
        return new Type(link === 0 ? "optional-ref" : "optional-bound", type.inner, null, null);
    }
    if (type.name === "&" || type.name === "&mut") {
        return link === 0 ? type : tied(type);
    }
    if (link === 1) {
        return new Type("copied-bound", tree.types.add(type), null, null);
    }
    const value = planned ? new Type("tsonic_runtime::Owned", tree.types.add(type), null, null) : type;
    if (link !== 2) {
        return value;
    }
    return new Type("tsonic_runtime::Borrowed", tree.types.add(value), null, null);
}

// An erased read union carries the address of its active payload.
// A union of scalar values has no borrowed storage to protect.
function carriesAddress(forms: Forms, id: TypeId): boolean {
    if (forms.layout.sliced(id)) {
        return true;
    }
    if (!forms.program.types.kind(id).same(kindUnion)) {
        return false;
    }
    for (let i: uint32 = 0; i < forms.program.types.memberCount(id); i += 1) {
        const part = forms.program.types.member(id, i);
        if (absence(forms.program, part)) {
            continue;
        }
        if (forms.layout.sliced(part) || pointer(forms.program, part, readPassing, forms.layout)) {
            return true;
        }
    }
    return false;
}

export function entryPoint(tree: mut<Tree>, forms: Forms, entry: Entry, alias: string): Export | Refusal {
    const instance = forms.program.instance(entry.instance);
    const item = forms.layout.routines.at(entry.instance);
    const signature = instance.signature;
    const loan =
        !signature.content.owned() && pointer(forms.program, signature.result, signature.content, forms.layout);
    const waits = instance.form.waits && !instance.form.yields;
    const selection: borrow<Selection> = forms.layout.selection;
    const body = selection.bodies.instance(entry.instance);
    const starts = selection.driver.executor === null && (waits || forms.layout.needsLoop(entry.instance.position));
    const site = siteOf(forms.program, entry.origin);
    if (loan && (instance.form.waits || instance.form.yields)) {
        return internal("the owned suspension result", site);
    }
    const id = waits ? forms.program.types.argument(signature.result, 0) : signature.result;
    const release: uint32 = signature.content.owned() ? forms.layout.releasePolicy(id) : 0;
    const result = contentType(tree, forms, id, signature.content, true);
    if (result === null) {
        return internal("public result type", site);
    }
    const origins = forms.program.types.binding(signature.origins);
    const optional = optionalLoan(tree, result);
    const nested = origins.count() !== 0 && !loan && !optional && scalarType(forms.program.types.kind(id)) === null;
    const mode = loan ? "loan" : optional ? "optional" : nested ? "bound" : "value";
    const output = loan ? tied(result) : optional ? new Type("optional-bound", result.inner, null, null) : result;
    if (output === null) {
        return internal("public dynamic loan", site);
    }
    let linked = zeros(signature.inputs.count);
    const contract = callerLoan(forms.program, forms.layout, signature, instance.form.waits || instance.form.yields);
    let wrap = contract || starts || mode !== "value" || release !== 0;
    if ((loan || optional) && origins.count() === 0) {
        return internal("the public result origin", site);
    }
    for (let i: uint32 = 0; mode !== "value" && i < origins.count(); i += 1) {
        const origin = origins.at(i);
        const at = originIndex(origin.parameter, signature.receiver);
        if (at >= signature.inputs.count) {
            return internal("public origin position", site);
        }
        if (origin.carried || linked.at(at) === 0) {
            linked.replace(at, origin.carried ? 2 : 1);
        }
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = forms.program.input(forms.program.at(signature.inputs, i));
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) {
            return internal("public input type", site);
        }
        const releaseInput = forms.layout.releasing.has(input.type);
        const planned = input.content.owned() && releaseInput;
        // A trait reference already borrows the erased object. Only the box stores it.
        const kind = forms.program.types.kind(input.type);
        const stored =
            forms.layout.carriesLoan(input.type) &&
            !kind.same(kindSlice) &&
            !(input.content.read() && kind.same(kindInterface));
        const erased = input.content.read() && !optionalLoan(tree, type) && carriesAddress(forms, input.type);
        const exposed = erased
            ? new Type(
                  linked.at(i) === 0 ? "borrowed-local" : "tsonic_runtime::Borrowed",
                  tree.types.add(type),
                  null,
                  null,
              )
            : stored && !optionalLoan(tree, type)
              ? aggregate(tree, type, linked.at(i), releaseInput)
              : expose(tree, type, linked.at(i), planned);
        if (exposed === null) {
            return internal("a checked public loan provider", site);
        }
        if (stored || erased || planned || optionalLoan(tree, type)) {
            wrap = true;
        }
        inputs.append(tree.types.add(exposed));
    }
    if (bodyExecutor(selection, body)) {
        const executor = executorReference(tree, forms.layout);
        if (executor === null) {
            return internal("public executor type", site);
        }
        inputs.append(tree.types.add(executor));
    }
    const run = tree.types.run(inputs);
    if (!wrap) {
        return new Export(item.scope(), item.name, alias, run, null);
    }
    const gate = new Gate(starts ? placeText(forms.program, instance.origin) : null, waits, mode, release, contract);
    const boundary = new Boundary(
        output,
        signature.content.mutable(),
        !instance.form.yields && !waits && selection.failures.body(body),
        gate,
    );
    return new Export(item.scope(), item.name, alias, run, boundary);
}
