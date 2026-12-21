import { issueCredential } from "../platform/identity.js";
import { NodeId } from "../model/ids.js";
import type { ModuleKey } from "../model/project.js";
import type { Span } from "../model/span.js";
import type { uint32 } from "../platform/core.js";
import type { NodeKind, SyntaxFile } from "../syntax/tree.js";
import type { ProgramData } from "./data.js";
import { type NodeRef, Read, ReferenceRange, validate } from "./references.js";

export type NodeRange = ReferenceRange<NodeId>;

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
        return issueCredential(this.#data.refs.node, child.index());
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
    functionModifier(): Span | null {
        const modifier = this.#data.syntax.functionModifier(this.#node);
        return modifier === null ? null : modifier.span;
    }
    children(): ChildRange { return new ChildRange(this.#data, this.#node); }
    exported(): boolean { return this.#data.syntax.isExported(this.#node); }
    stringValue(): string { return this.#data.syntax.stringValue(this.#node); }
    name(): string { return this.#data.syntax.spelling(this.#node); }
}

export class SourceUnit {
    readonly #data: ProgramData;
    readonly #file: SyntaxFile;

    constructor(data: ProgramData, file: SyntaxFile) {
        this.#data = data;
        this.#file = file;
    }

    key(): ModuleKey { return this.#file.parsed.unit().key(); }
    logicalPath(): string { return this.#file.parsed.unit().logicalPath(); }
    diagnosticPath(): string { return this.#file.parsed.unit().diagnosticPath(); }
    text(): string { return this.#file.parsed.unit().text().content(); }
    lineAt(offset: uint32): uint32 | null { return this.#file.parsed.lineAt(offset); }
    columnAt(offset: uint32): uint32 | null { return this.#file.parsed.columnAt(offset); }
    root(): NodeRef { return issueCredential(this.#data.refs.node, this.#file.root().index()); }

    nodes(): NodeRange {
        return new ReferenceRange<NodeId>(this.#data.refs.node, this.#file.start, this.#file.parsed.count());
    }

    node(reference: NodeRef): Read<CheckedNode> {
        const position = validate(this.#data.refs.node, reference, this.#data.syntax.count());
        if (!position.ok()) return Read.failure<CheckedNode>(position.issue());
        const node = new NodeId(position.value());
        if (this.#data.syntax.fileOf(node).position !== this.#file.position) return Read.crossed<CheckedNode>();
        return Read.success(new CheckedNode(this.#data, node));
    }
}
