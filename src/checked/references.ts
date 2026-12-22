import type { ModuleId } from "../source/project.js";
import { attach, attachRecord, inspect, protect, readRecord, storeRecord, type PrivateRecord, type PrivateValue } from "../platform/private.js";
import type { ReferenceCode } from "../platform/vocabulary.js";
export type { ReferenceCode } from "../platform/vocabulary.js";
import type { CoreDeclaration } from "../names/core.js";
import { type ContextId, type EntryId } from "../base/ids.js";
import { type TypeId } from "../types/type-rows.js";
import { type DeclarationId, type ScopeId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import { chooseLeft, chooseRight, isLeft, leftValue, rightValue, type Choice } from "../platform/choice.js";
import { move, type borrow, type ImplicitlyCopyable, invalidRange, isUint32, type owned, type uint32 } from "../platform/core.js";
import { type Authority, createAuthority, type Credential, inspectCredential, issueCredential } from "../platform/identity.js";

export type CoreRef = Credential<CoreDeclaration>;
export type ModuleRef = Credential<ModuleId>;
export type NodeRef = Credential<NodeId>;
export type DeclarationRef = Credential<DeclarationId>;
export type TypeRef = Credential<TypeId>;
export type EntryRef = Credential<EntryId>;
export type ScopeRef = Credential<ScopeId>;
export type ContextRef = Credential<ContextId>;

export class ReferenceIssue implements ImplicitlyCopyable {
    private readonly slot: PrivateValue<ReferenceCode>;

    constructor(code: ReferenceCode) {
        this.slot = protect("ReferenceIssue", code);
        this.attach();
    }

    private attach(): void { attach(this, this.slot); }

    code(): ReferenceCode { return inspect(this, this.slot, "ReferenceIssue"); }
}

export class Read<Value> {
    private readonly slot: PrivateRecord<Choice<Value, ReferenceIssue>>;

    private constructor(answer: owned<Choice<Value, ReferenceIssue>>) {
        this.slot = storeRecord("Read", move(answer));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static success<Value>(value: owned<Value>): Read<Value> {
        return new Read<Value>(chooseLeft<Value, ReferenceIssue>(move(value)));
    }

    static failure<Value>(issue: owned<ReferenceIssue>): Read<Value> {
        return new Read<Value>(chooseRight<Value, ReferenceIssue>(issue));
    }

    static crossed<Value>(): Read<Value> {
        return Read.failure<Value>(new ReferenceIssue("REF04"));
    }

    ok(): boolean { return isLeft(readRecord(this, this.slot, "Read")); }
    value(): borrow<Value> { return leftValue(readRecord(this, this.slot, "Read")); }
    issue(): borrow<ReferenceIssue> { return rightValue(readRecord(this, this.slot, "Read")); }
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
        this.core = createAuthority<CoreDeclaration>("core");
        this.module = createAuthority<ModuleId>("module");
        this.node = createAuthority<NodeId>("node");
        this.declaration = createAuthority<DeclarationId>("declaration");
        this.type = createAuthority<TypeId>("type");
        this.entry = createAuthority<EntryId>("entry");
        this.scope = createAuthority<ScopeId>("scope");
        this.context = createAuthority<ContextId>("context");
    }
}

export function validate<Key>(authority: Authority<Key>, reference: Credential<Key>, count: uint32): uint32 | ReferenceIssue {
    const credential = inspectCredential(authority, reference);
    if (!isLeft(credential)) {
        const otherOwner = rightValue(credential);
        return new ReferenceIssue(otherOwner ? "REF02" : "REF01");
    }
    const position = leftValue(credential);
    if (position >= count) return new ReferenceIssue("REF03");
    return position;
}

class ReferenceRangeFields<Key> {
    readonly issuer: borrow<Authority<Key>>;
    readonly start: uint32;
    readonly count: uint32;

    constructor(issuer: Authority<Key>, start: owned<uint32>, count: owned<uint32>) {
        this.issuer = issuer;
        this.start = start;
        this.count = count;
    }
}

export class ReferenceRange<Key> {
    private readonly slot: PrivateRecord<ReferenceRangeFields<Key>>;

    constructor(issuer: Authority<Key>, start: owned<uint32>, count: owned<uint32>) {
        this.slot = storeRecord("ReferenceRange", new ReferenceRangeFields<Key>(issuer, start, count));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 { return readRecord(this, this.slot, "ReferenceRange").count; }

    at(position: owned<uint32>): Credential<Key> {
        const view = readRecord(this, this.slot, "ReferenceRange");
        if (!isUint32(position) || position >= view.count) invalidRange("Invalid reference position");
        return issueCredential(view.issuer, view.start + position);
    }
}

export type ModuleRange = ReferenceRange<ModuleId>;
export type DeclarationRange = ReferenceRange<DeclarationId>;
export type EntryRange = ReferenceRange<EntryId>;
export type ContextRange = ReferenceRange<ContextId>;
