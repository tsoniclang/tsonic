import { Json } from "./json";
import { nameOf, parameter } from "./signatures";

export class Loans {
    private sources: Map<string, string>;
    private only: string;
    private receiver: string;
    error: string;

    constructor(j: Json, inputs: uint32, parent: uint32) {
        this.sources = new Map<string, string>();
        this.only = "";
        this.receiver = "";
        this.error = "";
        let position: uint32 = 0;
        for (const pair of j.children(inputs)) {
            const name = nameOf(j, pair, position);
            position += 1;
            const type = parameter(j, pair);
            const ref = j.get(type, "borrowed_ref");
            if (ref === 0) {
                if (containsLoan(j, type)) { this.error = "a loan inside an input has no independent origin"; }
                continue;
            }
            const nested = j.get(ref, "type");
            const slice = j.get(nested, "slice");
            const owner = j.get(slice === 0 ? nested : slice, "resolved_path");
            const local = owner !== 0 && anonymous(j, owner);
            if (!local && containsLoan(j, nested) && !copiedChain(j, ref)) { this.error = "a nested loan can escape"; }
            const lifetime = j.field(ref, "lifetime");
            if (lifetime === "'static") { this.error = "a static input loan can escape"; }
            if (!lifetime.isEmpty && lifetime !== "'_") {
                if (this.sources.has(lifetime)) { this.error = "an input lifetime also occurs in another input"; }
                this.sources.set(lifetime, name);
            }
            this.only = this.only.isEmpty ? name : "?";
            if (name === "this") { this.receiver = name; }
        }
        if (!this.receiver.isEmpty) {
            for (const param of j.children(j.get(j.get(parent, "generics"), "params"))) {
                if (j.get(j.get(param, "kind"), "lifetime") === 0) { continue; }
                const name = j.field(param, "name");
                if (!this.sources.has(name)) { this.sources.set(name, this.receiver); }
            }
        }
    }

    hasInputs(): boolean { return !this.only.isEmpty; }

    origin(lifetime: string): string {
        if (lifetime === "'static") { return ""; }
        if (!lifetime.isEmpty && lifetime !== "'_") {
            return this.sources.get(lifetime) ?? (this.only === "this" ? this.receiver : "");
        }
        if (!this.receiver.isEmpty) { return this.receiver; }
        return this.only === "?" ? "" : this.only;
    }
}

export function containsLoan(j: Json, type: uint32): boolean {
    if (j.key(type) === "borrowed_ref" || j.key(type) === "lifetime") { return true; }
    if (j.key(type) === "parenthesized") { return false; }
    for (const part of j.children(type)) {
        if (containsLoan(j, part)) { return true; }
    }
    return false;
}

function copiedChain(j: Json, ref: uint32): boolean {
    let at = ref;
    while (at !== 0) {
        if (j.field(at, "is_mutable") === "true" || j.field(at, "lifetime") === "'static") { return false; }
        const type = j.get(at, "type");
        if (j.get(type, "primitive") !== 0) { return true; }
        at = j.get(type, "borrowed_ref");
    }
    return false;
}

function anonymous(j: Json, owner: uint32): boolean {
    const list = j.get(j.get(owner, "args"), "angle_bracketed");
    for (const arg of j.children(j.get(list, "args"))) {
        if (j.field(arg, "lifetime") === "'_") { continue; }
        if (containsLoan(j, arg)) { return false; }
    }
    return true;
}
