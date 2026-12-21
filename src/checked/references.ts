import { Choice } from "../platform/choice.js";
import { isUint32, type uint32 } from "../platform/core.js";
import { Authority, type Credential } from "../platform/identity.js";

export type CoreRef = Credential<"core">;
export type ModuleRef = Credential<"module">;
export type NodeRef = Credential<"node">;
export type DeclarationRef = Credential<"declaration">;
export type TypeRef = Credential<"type">;
export type EntryRef = Credential<"entry">;
export type ScopeRef = Credential<"scope">;
export type ContextRef = Credential<"context">;

export type ReferenceCode = "REF01" | "REF02" | "REF03" | "REF04";

export class ReferenceIssue {
    readonly #code: ReferenceCode;

    constructor(code: ReferenceCode) {
        this.#code = code;
    }

    code(): ReferenceCode { return this.#code; }
}

export class Read<Value> {
    readonly #answer: Choice<Value, ReferenceIssue>;

    private constructor(answer: Choice<Value, ReferenceIssue>) {
        this.#answer = answer;
    }

    static success<Value>(value: Value): Read<Value> {
        return new Read<Value>(Choice.left(value));
    }

    static failure<Value>(issue: ReferenceIssue): Read<Value> {
        return new Read<Value>(Choice.right(issue));
    }

    static crossed<Value>(): Read<Value> {
        return Read.failure(new ReferenceIssue("REF04"));
    }

    ok(): boolean { return this.#answer.isLeft(); }
    value(): Value { return this.#answer.left(); }
    issue(): ReferenceIssue { return this.#answer.right(); }
}

type Domain = "core" | "module" | "node" | "declaration" | "type" | "entry" | "scope" | "context";

export class References {
    private readonly issuer = new Authority();

    issue<Kind extends Domain>(domain: Kind, position: uint32): Credential<Kind> {
        return this.issuer.issue(domain, position);
    }

    validate<Kind extends Domain>(domain: Kind, reference: Credential<NoInfer<Kind>>, count: uint32): Read<uint32> {
        const credential = this.issuer.read(domain, reference);
        if (!credential.isLeft()) {
            return Read.failure(new ReferenceIssue(credential.right() === "domain" ? "REF01" : "REF02"));
        }
        if (credential.left() >= count) return Read.failure(new ReferenceIssue("REF03"));
        return Read.success(credential.left());
    }
}

export class ReferenceRange<Kind extends Domain> {
    readonly #refs: References;
    readonly #domain: Kind;
    readonly #start: uint32;
    readonly #count: uint32;

    constructor(refs: References, domain: Kind, start: uint32, count: uint32) {
        this.#refs = refs;
        this.#domain = domain;
        this.#start = start;
        this.#count = count;
    }

    count(): uint32 { return this.#count; }

    at(position: uint32): Credential<Kind> {
        if (!isUint32(position) || position >= this.#count) throw new RangeError("Invalid reference position");
        return this.#refs.issue(this.#domain, this.#start + position);
    }
}

export type ModuleRange = ReferenceRange<"module">;
export type EntryRange = ReferenceRange<"entry">;
export type ContextRange = ReferenceRange<"context">;
