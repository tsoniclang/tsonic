import { NodeId } from "../model/ids.js";
import type { ModuleKey } from "../model/project.js";
import type { Span } from "../model/span.js";
import type { uint32 } from "../platform/core.js";
import type { NodeKind } from "../syntax/tree.js";
import type { ProgramData } from "./data.js";
import { type NodeRef, Read, ReferenceRange } from "./references.js";

export type NodeRange = ReferenceRange<"node">;

export class ChildRange {
    readonly #data: ProgramData;
    readonly #node: NodeId;

    constructor(data: ProgramData, node: NodeId) {
        this.#data = data;
        this.#node = node;
    }

    count(): uint32 { return this.#data.syntax.childCount(this.#node); }

    at(position: uint32): NodeRef {
        const child = this.#data.syntax.child(this.#node, position);
        return this.#data.refs.issue("node", child.index());
    }
}

export class CheckedNode {
    readonly #data: ProgramData;
    readonly #node: NodeId;

    constructor(data: ProgramData, node: NodeId) {
        this.#data = data;
        this.#node = node;
    }

    kind(): NodeKind { return this.#data.syntax.kind(this.#node); }
    span(): Span { return this.#data.syntax.span(this.#node); }
    children(): ChildRange { return new ChildRange(this.#data, this.#node); }
    exported(): boolean { return this.#data.syntax.isExported(this.#node); }
    stringValue(): string { return this.#data.syntax.stringValue(this.#node); }
    name(): string { return this.#data.syntax.spelling(this.#node); }
}

export class SourceUnit {
    readonly #data: ProgramData;

    constructor(data: ProgramData) {
        this.#data = data;
    }

    key(): ModuleKey { return this.#data.syntax.unit().key(); }
    logicalPath(): string { return this.#data.syntax.unit().logicalPath(); }
    diagnosticPath(): string { return this.#data.syntax.unit().diagnosticPath(); }
    text(): string { return this.#data.syntax.unit().text().content(); }
    lineAt(offset: uint32): uint32 | null { return this.#data.syntax.lineAt(offset); }
    columnAt(offset: uint32): uint32 | null { return this.#data.syntax.columnAt(offset); }
    root(): NodeRef { return this.#data.refs.issue("node", this.#data.syntax.root().index()); }

    nodes(): NodeRange {
        return new ReferenceRange(this.#data.refs, "node", 0, this.#data.syntax.count());
    }

    node(reference: NodeRef): Read<CheckedNode> {
        const position = this.#data.refs.validate("node", reference, this.#data.syntax.count());
        if (!position.ok()) return Read.failure(position.issue());
        return Read.success(new CheckedNode(this.#data, new NodeId(position.value())));
    }
}
