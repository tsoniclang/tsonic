import type { CoreDeclaration } from "../model/core.js";
import type { ContextId, DeclarationId, EntryId, ModuleId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import { chooseLeft, chooseRight, isLeft, leftValue, rightValue, type Choice } from "../platform/choice.js";
import { type borrow, invalidRange, isUint32, type uint32 } from "../platform/core.js";
import { Authority, type Credential } from "../platform/identity.js";

export type CoreRef = Credential<CoreDeclaration>;
export type ModuleRef = Credential<ModuleId>;
export type NodeRef = Credential<NodeId>;
export type DeclarationRef = Credential<DeclarationId>;
export type TypeRef = Credential<TypeId>;
export type EntryRef = Credential<EntryId>;
export type ScopeRef = Credential<ScopeId>;
export type ContextRef = Credential<ContextId>;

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
        return new Read<Value>(chooseLeft<Value, ReferenceIssue>(value));
    }

    static failure<Value>(issue: ReferenceIssue): Read<Value> {
        return new Read<Value>(chooseRight<Value, ReferenceIssue>(issue));
    }

    static crossed<Value>(): Read<Value> {
        return Read.failure<Value>(new ReferenceIssue("REF04"));
    }

    ok(): boolean { return isLeft(this.#answer); }
    value(): borrow<Value> { return leftValue(this.#answer); }
    issue(): borrow<ReferenceIssue> { return rightValue(this.#answer); }
}

export class References {
    readonly core: Authority<CoreDeclaration>;
    readonly module: Authority<ModuleId>;
    readonly node: Authority<NodeId>;
    readonly declaration: Authority<DeclarationId>;
    readonly type: Authority<TypeId>;
    readonly entry: Authority<EntryId>;
    readonly scope: Authority<ScopeId>;
    readonly context: Authority<ContextId>;

    constructor() {
        this.core = new Authority<CoreDeclaration>("core");
        this.module = new Authority<ModuleId>("module");
        this.node = new Authority<NodeId>("node");
        this.declaration = new Authority<DeclarationId>("declaration");
        this.type = new Authority<TypeId>("type");
        this.entry = new Authority<EntryId>("entry");
        this.scope = new Authority<ScopeId>("scope");
        this.context = new Authority<ContextId>("context");
    }
}

export function validate<Key>(authority: Authority<Key>, reference: Credential<Key>, count: uint32): Read<uint32> {
    const credential = authority.read(reference);
    if (!isLeft(credential)) {
        return Read.failure<uint32>(new ReferenceIssue(rightValue(credential) === "domain" ? "REF01" : "REF02"));
    }
    const position = leftValue(credential);
    if (position >= count) return Read.failure<uint32>(new ReferenceIssue("REF03"));
    return Read.success(position);
}

export class ReferenceRange<Key> {
    readonly #issuer: Authority<Key>;
    readonly #start: uint32;
    readonly #count: uint32;

    constructor(issuer: Authority<Key>, start: uint32, count: uint32) {
        this.#issuer = issuer;
        this.#start = start;
        this.#count = count;
    }

    count(): uint32 { return this.#count; }

    at(position: uint32): Credential<Key> {
        if (!isUint32(position) || position >= this.#count) invalidRange("Invalid reference position");
        return this.#issuer.issue(this.#start + position);
    }
}

export type ModuleRange = ReferenceRange<ModuleId>;
export type EntryRange = ReferenceRange<EntryId>;
export type ContextRange = ReferenceRange<ContextId>;
