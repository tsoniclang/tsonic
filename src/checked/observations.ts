import type { CheckedBody, UseKind } from "../check/operations.js";
import type { DeclarationId, EntryId, TypeId } from "../model/ids.js";
import type { uint32 } from "../platform/core.js";
import type { TypeKind } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { ContextRef, DeclarationRef, EntryRef, ModuleRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export class CheckedRoot {
    readonly #data: ProgramData;

    constructor(data: ProgramData) {
        this.#data = data;
    }

    module(): ModuleRef { return this.#data.refs.issue("module", 0); }
    entry(): EntryRef { return this.#data.refs.issue("entry", this.#data.selected.index()); }
}

export class CheckedDeclaration {
    readonly #data: ProgramData;
    readonly #id: DeclarationId;

    constructor(data: ProgramData, id: DeclarationId) {
        this.#data = data;
        this.#id = id;
    }

    module(): ModuleRef { return this.#data.refs.issue("module", 0); }
    functionNode(): NodeRef { return this.#data.refs.issue("node", this.#data.bindings.functionNode(this.#id).index()); }
    nameNode(): NodeRef { return this.#data.refs.issue("node", this.#data.bindings.nameNode(this.#id).index()); }
    name(): string { return this.#data.syntax.spelling(this.#data.bindings.nameNode(this.#id)); }
    exported(): boolean { return this.#data.bindings.exported(this.#data.syntax, this.#id); }
    callableType(): TypeRef { return this.#data.refs.issue("type", this.#data.headers.callableType(this.#id).index()); }
    resultType(): TypeRef { return this.#data.refs.issue("type", this.#data.headers.resultType(this.#id).index()); }
}

export class CheckedType {
    readonly #data: ProgramData;
    readonly #id: TypeId;

    constructor(data: ProgramData, id: TypeId) {
        this.#data = data;
        this.#id = id;
    }

    kind(): TypeKind { return this.#data.headers.types().kind(this.#id); }

    parameterCount(): uint32 { return this.#data.headers.types().parameterCount(this.#id); }

    parameterType(position: uint32): TypeRef {
        const parameter = this.#data.headers.types().parameterType(this.#id, position);
        return this.#data.refs.issue("type", parameter.index());
    }

    resultType(): TypeRef {
        const result = this.#data.headers.types().resultType(this.#id);
        return this.#data.refs.issue("type", result.index());
    }
}

export class CheckedEntry {
    readonly #data: ProgramData;
    readonly #id: EntryId;
    readonly #record: CheckedBody;

    constructor(data: ProgramData, id: EntryId) {
        this.#data = data;
        this.#id = id;
        this.#record = data.bodies.entry(id);
    }

    name(): string {
        const name = this.#data.bindings.nameNode(this.#record.declaration());
        return this.#data.syntax.spelling(name);
    }

    declaration(): DeclarationRef { return this.#data.refs.issue("declaration", this.#record.declaration().index()); }
    functionNode(): NodeRef { return this.#data.refs.issue("node", this.#record.functionNode().index()); }
    body(): NodeRef { return this.#data.refs.issue("node", this.#record.body().index()); }
    scope(): ScopeRef { return this.#data.refs.issue("scope", this.#record.scope().index()); }
    context(): ContextRef { return this.#data.refs.issue("context", this.#id.index()); }
    callableType(): TypeRef { return this.#data.refs.issue("type", this.#record.callableType().index()); }
    resultType(): TypeRef { return this.#data.refs.issue("type", this.#record.resultType().index()); }
}

export class CheckedUse {
    readonly #role: UseKind;
    readonly #node: NodeRef;
    readonly #context: ContextRef;
    readonly #data: ProgramData;
    readonly #entry: EntryId;

    readonly #slot: uint32 | null;

    constructor(data: ProgramData, entry: EntryId, role: UseKind, slot: uint32 | null, node: NodeRef, context: ContextRef) {
        this.#data = data;
        this.#slot = slot;
        this.#entry = entry;
        this.#role = role;
        this.#node = node;
        this.#context = context;
    }

    kind(): UseKind { return this.#role; }
    node(): NodeRef { return this.#node; }
    context(): ContextRef { return this.#context; }

    declaration(): DeclarationRef {
        if (this.#role !== "Function" && this.#role !== "DefiningName") throw new Error("Not a declaration use");
        return this.#data.refs.issue("declaration", this.#data.bodies.entry(this.#entry).declaration().index());
    }

    callableType(): TypeRef {
        if (this.#role !== "Function") throw new Error("Not a function use");
        return this.#data.refs.issue("type", this.#data.bodies.entry(this.#entry).callableType().index());
    }

    entry(): EntryRef {
        if (this.#role !== "Function") throw new Error("Not a function use");
        return this.#data.refs.issue("entry", this.#entry.index());
    }

    parameterPosition(): uint32 | null { return this.#slot; }

    type(): TypeRef {
        const entry = this.#data.bodies.entry(this.#entry);
        if (this.#slot !== null) {
            const parameter = this.#data.headers.types().parameterType(entry.callableType(), this.#slot);
            return this.#data.refs.issue("type", parameter.index());
        }
        if (this.#role !== "Annotation") throw new Error("Expected a typed use");
        return this.#data.refs.issue("type", entry.resultType().index());
    }

    scope(): ScopeRef {
        if (this.#role !== "Block") throw new Error("Not a block use");
        return this.#data.refs.issue("scope", this.#data.bodies.entry(this.#entry).scope().index());
    }
}

export class CheckedExit {
    readonly #block: NodeRef;
    readonly #scope: ScopeRef;
    readonly #context: ContextRef;
    readonly #reason: "Normal";

    constructor(reason: "Normal", block: NodeRef, scope: ScopeRef, context: ContextRef) {
        this.#reason = reason;
        this.#block = block;
        this.#scope = scope;
        this.#context = context;
    }

    kind(): "Normal" { return this.#reason; }
    block(): NodeRef { return this.#block; }
    scope(): ScopeRef { return this.#scope; }
    context(): ContextRef { return this.#context; }
    cleanupCount(): uint32 { return 0; }
}

export class ExitRange {
    readonly #exit: CheckedExit;

    constructor(exit: CheckedExit) {
        this.#exit = exit;
    }

    count(): uint32 { return 1; }

    at(position: uint32): CheckedExit {
        if (position !== 0) throw new RangeError("Invalid exit position");
        return this.#exit;
    }
}
