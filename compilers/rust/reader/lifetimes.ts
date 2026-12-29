import { Document } from "./document";
import { Json } from "./json";
import { nameOf, parameter } from "./signatures";

// A job's loan is bound to its receiver. A fresh callback quantifies
// its own input lifetime. Neither is an unconstrained nested loan.
export function freshToken(doc: Document, type: uint32): uint32 {
    const j: borrow<Json> = doc.json;
    const bounds = j.children(j.get(type, "impl_trait"));
    if (bounds.len() !== 1) {
        return 0;
    }
    const bound = j.get(bounds[0], "trait_bound");
    const parameters = j.children(j.get(bound, "generic_params"));
    if (j.field(bound, "modifier") !== "none" || parameters.len() !== 1) {
        return 0;
    }
    const parameter = parameters[0];
    const lifetime = j.get(j.get(parameter, "kind"), "lifetime");
    if (lifetime === 0 || j.first(j.get(lifetime, "outlives")) !== 0) {
        return 0;
    }
    const trait = j.get(bound, "trait");
    if (doc.canonical(j.field(trait, "id")) !== "core::ops::function::FnOnce") {
        return 0;
    }
    const signature = j.get(j.get(trait, "args"), "parenthesized");
    const inputs = j.children(j.get(signature, "inputs"));
    if (inputs.len() !== 1) {
        return 0;
    }
    const reference = j.get(inputs[0], "borrowed_ref");
    if (j.field(reference, "is_mutable") !== "false" || j.field(reference, "lifetime") === "'static") {
        return 0;
    }
    const token = j.get(j.get(reference, "type"), "resolved_path");
    if (doc.canonical(j.field(token, "id")) !== "tsonic_runtime::scope::Group") {
        return 0;
    }
    const argumentsList = j.get(j.get(token, "args"), "angle_bracketed");
    const args = j.children(j.get(argumentsList, "args"));
    if (args.len() !== 2 || j.field(args[0], "lifetime") !== j.field(parameter, "name")) {
        return 0;
    }
    if (j.field(args[1], "lifetime") === "'static") {
        return 0;
    }
    return unitResult(doc, signature) ? token : 0;
}

function unitResult(doc: Document, signature: uint32): boolean {
    const j: borrow<Json> = doc.json;
    const output = j.get(j.get(signature, "output"), "resolved_path");
    if (doc.canonical(j.field(output, "id")) !== "core::result::Result") {
        return false;
    }
    const result = j.children(j.get(j.get(j.get(output, "args"), "angle_bracketed"), "args"));
    if (result.len() !== 2) {
        return false;
    }
    const unit = j.get(j.get(result[0], "type"), "tuple");
    if (unit === 0 || j.first(unit) !== 0) {
        return false;
    }
    const error = j.get(j.get(result[1], "type"), "resolved_path");
    const path = doc.canonical(j.field(error, "id"));
    return path === "tsonic_runtime::fault::Failure" || path === "tsonic_runtime::Failure";
}

// Only this owned trait object supplies a static default. A lifetime
// key with a null value is not evidence about any other nested input.
export function boxedAction(doc: Document, path: uint32): boolean {
    const j: borrow<Json> = doc.json;
    if (doc.canonical(j.field(path, "id")) !== "alloc::boxed::Box") {
        return false;
    }
    const args = j.get(j.get(path, "args"), "angle_bracketed");
    const items = j.children(j.get(args, "args"));
    if (items.len() !== 1 || j.first(j.get(args, "constraints")) !== 0) {
        return false;
    }
    const object = j.get(j.get(items[0], "type"), "dyn_trait");
    const lifetime = j.get(object, "lifetime");
    if (lifetime === 0 || (j.kind(lifetime) !== "null" && j.text(lifetime) !== "'static")) {
        return false;
    }
    const traits = j.children(j.get(object, "traits"));
    if (traits.len() !== 1 || j.first(j.get(traits[0], "generic_params")) !== 0) {
        return false;
    }
    const trait = j.get(traits[0], "trait");
    if (doc.canonical(j.field(trait, "id")) !== "core::ops::function::FnOnce") {
        return false;
    }
    const signature = j.get(j.get(trait, "args"), "parenthesized");
    return signature !== 0 && j.first(j.get(signature, "inputs")) === 0 && unitResult(doc, signature);
}

export class Loans {
    private sources: Map<string, string>;
    private only: string;
    private receiver: string;
    error: string;

    constructor(doc: Document, inputs: uint32, parent: uint32) {
        const j: borrow<Json> = doc.json;
        this.sources = new Map<string, string>();
        this.only = "";
        this.receiver = "";
        this.error = "";
        let position: uint32 = 0;
        for (const pair of j.children(inputs)) {
            const name = nameOf(j, pair, position, j.key(parent) === "primitive");
            position += 1;
            const type = parameter(j, pair);
            const ref = j.get(type, "borrowed_ref");
            if (ref === 0) {
                if (doc.canonical(j.field(j.get(type, "resolved_path"), "id")) === "tsonic_runtime::scope::Job") {
                    continue;
                }
                if (freshToken(doc, type) !== 0 || boxedAction(doc, j.get(type, "resolved_path"))) {
                    continue;
                }
                if (containsLoan(j, type)) {
                    this.error = "a loan inside an input has no independent origin";
                }
                continue;
            }
            const nested = j.get(ref, "type");
            const slice = j.get(nested, "slice");
            const owner = j.get(slice === 0 ? nested : slice, "resolved_path");
            const local = owner !== 0 && anonymous(j, owner);
            if (!local && containsLoan(j, nested) && !copiedChain(j, ref)) {
                this.error = "a nested loan can escape";
            }
            const lifetime = j.field(ref, "lifetime");
            if (lifetime === "'static") {
                this.error = "a static input loan can escape";
            }
            if (!lifetime.isEmpty() && lifetime !== "'_") {
                if (this.sources.containsKey(lifetime)) {
                    this.error = "an input lifetime also occurs in another input";
                }
                this.sources.set(lifetime, name);
            }
            this.only = this.only.isEmpty() ? name : "?";
            if (name === "this") {
                this.receiver = name;
            }
        }
        if (!this.receiver.isEmpty()) {
            for (const param of j.children(j.get(j.get(parent, "generics"), "params"))) {
                if (j.get(j.get(param, "kind"), "lifetime") === 0) {
                    continue;
                }
                const name = j.field(param, "name");
                if (!this.sources.containsKey(name)) {
                    this.sources.set(name, this.receiver);
                }
            }
        }
    }

    hasInputs(): boolean {
        return !this.only.isEmpty();
    }

    origin(lifetime: string): string {
        if (lifetime === "'static") {
            return "";
        }
        if (!lifetime.isEmpty() && lifetime !== "'_") {
            return this.sources.get(lifetime) ?? (this.only === "this" ? this.receiver : "");
        }
        if (!this.receiver.isEmpty()) {
            return this.receiver;
        }
        return this.only === "?" ? "" : this.only;
    }
}

export function containsLoan(j: Json, type: uint32): boolean {
    if (j.key(type) === "borrowed_ref" || j.key(type) === "lifetime") {
        return true;
    }
    if (j.key(type) === "parenthesized") {
        return false;
    }
    for (const part of j.children(type)) {
        if (containsLoan(j, part)) {
            return true;
        }
    }
    return false;
}

function copiedChain(j: Json, ref: uint32): boolean {
    let at = ref;
    while (at !== 0) {
        if (j.field(at, "is_mutable") === "true" || j.field(at, "lifetime") === "'static") {
            return false;
        }
        const type = j.get(at, "type");
        if (j.get(type, "primitive") !== 0) {
            return true;
        }
        at = j.get(type, "borrowed_ref");
    }
    return false;
}

function anonymous(j: Json, owner: uint32): boolean {
    const list = j.get(j.get(owner, "args"), "angle_bracketed");
    for (const arg of j.children(j.get(list, "args"))) {
        if (j.field(arg, "lifetime") === "'_") {
            continue;
        }
        if (containsLoan(j, arg)) {
            return false;
        }
    }
    return true;
}
