import type { Body } from "@core/bodies/body";
import { concat, decimal } from "../../platform/format.js";
import { kindSlice, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { readPassing } from "@types/rows/type-rows";
import { absence } from "../../layout/union.js";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import type { Entry } from "@program/rows/boundary";
import { siteOf, unsupported, type Refusal } from "@program/targets/refusal";
import { type borrow, type mut, type uint32 } from "@platform/core";
import { scalarType } from "../../layout/shape.js";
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

function optionalLoan(tree: Tree, type: Type): boolean {
    const inner = type.inner;
    return type.name === "Option" && inner !== null && tree.types.at(inner).name === "core::ptr::NonNull";
}

// A public aggregate can be consumed or inspected without returning
// any of its loans. Keep the lifetime wrapper in both signatures.
function aggregate(tree: mut<Tree>, type: Type, link: uint32, planned: boolean): Type | null {
    const value = type.inner;
    if (type.name === "&" && value === null) return null;
    const inner = type.name === "&" && value !== null ? value : tree.types.add(type);
    const owner = planned ? tree.types.add(new Type("tsonic_runtime::Owned", inner, null, null)) : inner;
    if (type.name === "&") {
        const binding = tree.types.add(new Type("borrowed-local", owner, null, null));
        return new Type(link === 0 ? "&" : "&'a", binding, null, null);
    }
    if (link === 1) return null;
    return new Type(link === 0 ? "borrowed-local" : "tsonic_runtime::Borrowed", owner, null, null);
}

function expose(tree: mut<Tree>, type: Type, link: uint32, planned: boolean): Type | null {
    if (optionalLoan(tree, type)) return new Type(link === 0 ? "optional-ref" : "optional-bound", type.inner, null, null);
    if (type.name === "&" || type.name === "&mut") return link === 0 ? type : tied(type);
    if (link === 1) return null;
    const value = planned ? new Type("tsonic_runtime::Owned", tree.types.add(type), null, null) : type;
    if (link !== 2) return value;
    return new Type("tsonic_runtime::Borrowed", tree.types.add(value), null, null);
}

// An erased read union carries the address of its active payload.
// A union of scalar values has no borrowed storage to protect.
function carriesAddress(forms: Forms, id: TypeId): boolean {
    if (forms.layout.sliced(id)) return true;
    if (!forms.program.types.kind(id).same(kindUnion)) return false;
    for (let i: uint32 = 0; i < forms.program.types.memberCount(id); i += 1) {
        const part = forms.program.types.member(id, i);
        if (absence(forms.program, part)) continue;
        if (forms.layout.sliced(part) || pointer(forms.program, part, readPassing, forms.layout)) return true;
    }
    return false;
}

export function entryPoint(tree: mut<Tree>, forms: Forms, entry: Entry, alias: string): Export | Refusal {
    const instance = forms.program.rows.instances.at(entry.instance);
    const module = moduleName(instance.module);
    const name = functionName(entry.instance);
    const signature = instance.signature;
    const loan = !signature.content.owned() && pointer(forms.program, signature.result, signature.content, forms.layout);
    const waits = instance.form.waits && !instance.form.yields;
    const starts = waits || forms.layout.needsLoop(entry.instance.position);
    const site = siteOf(forms.program, instance.origin);
    if (loan && (instance.form.waits || instance.form.yields)) return unsupported("RUST", "suspending loan boundary", site);
    const id = waits ? forms.program.types.argument(signature.result, 0) : signature.result;
    const release: uint32 = signature.content.owned() ? forms.layout.releasePolicy(id) : 0;
    const result = contentType(tree, forms, id, signature.content, true);
    if (result === null) return unsupported("RUST", "public result type", site);
    const origins = forms.program.types.binding(signature.origins);
    const optional = optionalLoan(tree, result);
    const nested = origins.count() !== 0 && !loan && !optional && scalarType(forms.program.types.kind(id)) === null;
    const mode = loan ? "loan" : optional ? "optional" : nested ? "bound" : "value";
    const output = loan ? tied(result) : optional ? new Type("optional-bound", result.inner, null, null) : result;
    if (output === null) return unsupported("RUST", "public dynamic loan", site);
    let linked = zeros(signature.inputs.count);
    let wrap = starts || mode !== "value" || release !== 0;
    if ((loan || optional) && origins.count() === 0) return unsupported("RUST", "public result without an input origin", site);
    for (let i: uint32 = 0; mode !== "value" && i < origins.count(); i += 1) {
        const origin = origins.at(i);
        const parameter = origin.parameter;
        const offset: uint32 = signature.receiver ? 1 : 0;
        const at: uint32 = parameter === null ? 0 : parameter + offset;
        if (at >= signature.inputs.count) return unsupported("RUST", "public origin position", site);
        if (origin.carried || linked.at(at) === 0) linked.replace(at, origin.carried ? 2 : 1);
    }
    let inputs = new IdList<Type>();
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = forms.program.rows.inputs.at(forms.program.rows.pool.at(signature.inputs, i));
        // A foreign caller could supply an implementation even when no
        // construction is reachable in the closed part of the program.
        if (forms.layout.needsDelivery(input.type)) return missingDelivery(forms, entry, i);
        const type = contentType(tree, forms, input.type, input.content, true);
        if (type === null) return unsupported("RUST", "public input type", site);
        const releaseInput = forms.layout.releasing.has(input.type);
        const planned = input.content.owned() && releaseInput;
        const stored = !input.content.mutable() && forms.layout.carriesLoan(input.type)
            && !forms.program.types.kind(input.type).same(kindSlice);
        const erased = input.content.read() && !optionalLoan(tree, type) && carriesAddress(forms, input.type);
        const exposed = erased ? new Type(linked.at(i) === 0 ? "borrowed-local" : "tsonic_runtime::Borrowed", tree.types.add(type), null, null)
            : stored && !optionalLoan(tree, type) ? aggregate(tree, type, linked.at(i), releaseInput) : expose(tree, type, linked.at(i), planned);
        if (exposed === null) return unsupported("RUST", "public loan from an erased input", site);
        if (stored || erased || planned || optionalLoan(tree, type)) wrap = true;
        inputs.append(tree.types.add(exposed));
    }
    const run = tree.types.run(inputs);
    if (!wrap) return new Export(module, name, alias, run, null);
    const gate = new Gate(starts ? placeText(forms.program, instance.origin) : null, waits, mode, release);
    const boundary = new Boundary(output, signature.content.mutable(), !instance.form.yields && instance.code.facts.fails, gate);
    return new Export(module, name, alias, run, boundary);
}

function missingDelivery(forms: Forms, entry: Entry, index: uint32): Refusal {
    const instance = forms.program.rows.instances.at(entry.instance);
    const body: borrow<Body> = instance.code.body;
    const slot = body.rows.slots.at(body.rows.pool.at(body.inputs, index));
    const name = slot.name;
    const label = name === null || name.text === null ? decimal(index + 1) : name.text;
    const detail = concat("public interface delivery for ", concat(entry.name, concat(" parameter ", label)));
    return unsupported("RUST", detail, siteOf(forms.program, name === null ? instance.origin : name.origin));
}
