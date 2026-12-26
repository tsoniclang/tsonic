import { Json } from "./json";
import { nameOf, parameter } from "./signatures";

export class Loans {
    private sources: Map<string, string>;
    private only: string;
    private receiver: string;
    error: string;

    constructor(j: Json, inputs: uint32) {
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
            if (containsLoan(j, j.get(ref, "type"))) { this.error = "a nested loan can escape"; }
            const lifetime = j.field(ref, "lifetime");
            if (lifetime === "'static") { this.error = "a static input loan can escape"; }
            if (!lifetime.isEmpty && lifetime !== "'_") {
                if (this.sources.has(lifetime)) { this.error = "an input lifetime also occurs in another input"; }
                this.sources.set(lifetime, name);
            }
            this.only = this.only.isEmpty ? name : "?";
            if (name === "this") { this.receiver = name; }
        }
    }

    origin(lifetime: string): string {
        if (!lifetime.isEmpty && lifetime !== "'_") { return this.sources.get(lifetime) ?? ""; }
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
