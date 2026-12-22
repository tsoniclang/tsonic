import { legacyFunctionModifier, legacyIsExported, legacyKind, legacySpelling, legacyStringValue } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { NodeKind } from "../platform/vocabulary.js";
export type { NodeKind } from "../platform/vocabulary.js";
import { issueCredential } from "../platform/identity.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { ModuleKey } from "../source/project.js";
import { readSpan, type Span } from "../source/span.js";
import { Error, is, type borrow, type origins, type owned, type uint32 } from "../platform/core.js";
import type { SyntaxFile } from "../syntax/file.js";
import type { ProgramData } from "./data.js";
import { type NodeRef, Read, ReferenceRange, validate, type ReferenceIssue } from "./references.js";

export type NodeRange = ReferenceRange<NodeId>;

class ChildRangeFields {
    readonly data: borrow<ProgramData>;
    readonly node: NodeId;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.data = data;
        this.node = node;
    }
}

export class ChildRange {
    private readonly slot: PrivateRecord<ChildRangeFields>;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.slot = storeRecord("ChildRange", new ChildRangeFields(data, node));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 {
        const view = readRecord(this, this.slot, "ChildRange");
        return view.data.bindings.syntax().childCount(view.node);
    }

    at(position: owned<uint32>): NodeRef {
        const view = readRecord(this, this.slot, "ChildRange");
        const child = view.data.bindings.syntax().child(view.node, position);
        return issueCredential(view.data.refs.node, child.position);
    }
}

class CheckedNodeFields {
    readonly data: borrow<ProgramData>;
    readonly node: NodeId;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.data = data;
        this.node = node;
    }
}

export class CheckedNode {
    private readonly slot: PrivateRecord<CheckedNodeFields>;

    constructor(data: ProgramData, node: owned<NodeId>) {
        this.slot = storeRecord("CheckedNode", new CheckedNodeFields(data, node));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    kind(): NodeKind {
        const view = readRecord(this, this.slot, "CheckedNode");
        return view.data.names.node(legacyKind(view.data.bindings.syntax(), view.node));
    }
    span(): Span {
        const view = readRecord(this, this.slot, "CheckedNode");
        return view.data.bindings.syntax().span(view.node);
    }
    functionModifier(): Span | null {
        const view = readRecord(this, this.slot, "CheckedNode");
        const modifier = legacyFunctionModifier(view.data.bindings.syntax(), view.node);
        return modifier === null ? null : readSpan(modifier.span);
    }
    children(): ChildRange {
        const view = readRecord(this, this.slot, "CheckedNode");
        return new ChildRange(view.data, view.node);
    }
    exported(): boolean {
        const view = readRecord(this, this.slot, "CheckedNode");
        return legacyIsExported(view.data.bindings.syntax(), view.node);
    }
    stringValue(): string {
        const view = readRecord(this, this.slot, "CheckedNode");
        return legacyStringValue(view.data.bindings.syntax(), view.node);
    }
    name(): string {
        const view = readRecord(this, this.slot, "CheckedNode");
        return legacySpelling(view.data.bindings.syntax(), view.node);
    }
}

class SourceUnitFields {
    readonly data: borrow<ProgramData>;
    readonly file: borrow<SyntaxFile>;

    constructor(data: ProgramData, position: owned<uint32>) {
        this.data = data;
        this.file = data.bindings.syntax().file(position);
    }
}

export class SourceUnit {
    private readonly slot: PrivateRecord<SourceUnitFields>;

    constructor(data: ProgramData, position: owned<uint32>) {
        this.slot = storeRecord("SourceUnit", new SourceUnitFields(data, position));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    key(): ModuleKey { return readRecord(this, this.slot, "SourceUnit").file.parsed.unit().key(); }
    logicalPath(): string { return readRecord(this, this.slot, "SourceUnit").file.parsed.unit().logicalPath(); }
    diagnosticPath(): string { return readRecord(this, this.slot, "SourceUnit").file.parsed.unit().diagnosticPath(); }
    text(): string { return readRecord(this, this.slot, "SourceUnit").file.parsed.unit().text().content(); }
    lineAt(offset: uint32): uint32 | null { return readRecord(this, this.slot, "SourceUnit").file.parsed.lineAt(offset); }
    columnAt(offset: uint32): uint32 | null {
        return readRecord(this, this.slot, "SourceUnit").file.parsed.columnAt(offset);
    }
    root(): NodeRef {
        const view = readRecord(this, this.slot, "SourceUnit");
        return issueCredential(view.data.refs.node, view.file.root().position);
    }

    nodes(): NodeRange {
        const view = readRecord(this, this.slot, "SourceUnit");
        return new ReferenceRange<NodeId>(view.data.refs.node, view.file.start, view.file.parsed.count());
    }

    node(reference: NodeRef): origins<Read<CheckedNode>, this> {
        const view = readRecord(this, this.slot, "SourceUnit");
        const position = validate(view.data.refs.node, reference, view.data.bindings.syntax().count());
        if (is<ReferenceIssue>(position)) return Read.failure<CheckedNode>(position);
        const node = new Id<Node>(position);
        if (view.data.bindings.syntax().fileOf(node).position !== view.file.position) return Read.crossed<CheckedNode>();
        return Read.success(new CheckedNode(view.data, node));
    }
}
