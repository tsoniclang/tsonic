import { legacyKind, legacyLoopBody, legacyLoopStep, legacyLoopTest, formBlock, formFor } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { chargeSpecialization } from "../diagnostics/dimensions.js";
import { type ExitReason, exitNormal } from "./control.js";
import { type NodeList } from "../syntax/node.js";
import type { ReleaseSlot } from "./release-profile.js";
import type { Bindings } from "../binding/scopes.js";
import type { Reports } from "../diagnostics/reports.js";
import { Instances, type Instance } from "./instances.js";
import { type DeclarationId, type ScopeId } from "../names/declaration.js";
import { type InstanceId } from "../base/ids.js";
import { type NodeId, type Node } from "../syntax/node.js";
import { move, Error, invalidRange, isUint32, type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../platform/core.js";
import { PairIndex } from "../base/pair-index.js";
import { appendRow, createList, editRow, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";

export class Completion implements ImplicitlyCopyable {
    readonly kind: ExitReason;
    readonly source: NodeId;

    readonly obligation: NodeId | null;

    constructor(kind: ExitReason, source: NodeId, obligation: NodeId | null) {
        this.obligation = obligation;
        this.kind = kind;
        this.source = source;
    }
}

export class ExitStreamId implements ImplicitlyCopyable {
    private readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }

    index(): uint32 { return this.position; }
}

export class ScopeExits {
    readonly block: NodeId;
    readonly first: uint32;
    readonly after: uint32;
    readonly normal: boolean;
    readonly stream: ExitStreamId;
    private readonly cleanups: NodeList | null;

    constructor(block: NodeId, first: uint32, after: uint32, stream: ExitStreamId, normal: boolean, cleanups: owned<NodeList | null>) {
        if (first > after) throw new Error("Inverted scope exit range");
        this.cleanups = move(cleanups);
        this.block = block;
        this.first = first;
        this.after = after;
        this.normal = normal;
        this.stream = stream;
    }

    cleanup(): borrow<NodeList | null> { return this.cleanups; }

    cleanupCount(instances: Instances, id: InstanceId | null): uint32 {
        if (id !== null) {
            const instance = instances.request(id);
            const index = instance.orderIndex(this.block);
            if (index !== null) return instance.orderAt(index).count();
        }
        return this.cleanups === null ? 0 : this.cleanups.count();
    }

    cleanupSource(instances: Instances, id: InstanceId | null, position: uint32): NodeId | null {
        if (id !== null) {
            const instance = instances.request(id);
            const index = instance.orderIndex(this.block);
            if (index !== null) {
                const order = instance.orderAt(index);
                return position === order.count() ? null : order.at(position);
            }
        }
        if (this.cleanups === null || position === this.cleanups.count()) return null;
        return this.cleanups.at(position);
    }

    exitCount(): uint32 {
        const count = this.after - this.first;
        return this.normal ? count + 1 : count;
    }
}

export class CheckedScopes {
    readonly declaration: DeclarationId;
    private readonly firstScope: ScopeId | null;
    private ranges: List<ScopeExits | null>;
    private streams: List<List<Completion>>;
    private releases: List<ReleaseSlot> | null;
    private bySite: PairIndex | null;

    constructor(declaration: DeclarationId, first: ScopeId | null) {
        this.ranges = createList<ScopeExits | null>();
        this.streams = createList<List<Completion>>();
        this.releases = null;
        this.bySite = null;
        this.declaration = declaration;
        this.firstScope = first;
    }

    first(): ScopeId {
        if (this.firstScope === null) throw new Error("No lexical scope");
        return this.firstScope;
    }

    recordRelease(this: mut<CheckedScopes>, slot: ReleaseSlot): void {
        if (this.releases === null) this.releases = createList<ReleaseSlot>();
        if (this.bySite === null) this.bySite = new PairIndex();
        if (this.bySite.insert(slot.source.position, 0, rowCount(this.releases)) !== null) throw new Error("Duplicate release site");
        appendRow(this.releases, slot);
    }

    releaseAtSource(site: NodeId): ReleaseSlot | null {
        const index = this.bySite === null ? null : this.bySite.lookup(site.position, 0);
        return index === null ? null : this.releaseAt(index);
    }

    releaseCount(): uint32 { return this.releases === null ? 0 : rowCount(this.releases); }

    releaseAt(index: uint32): ReleaseSlot {
        if (this.releases === null || !isUint32(index) || index >= rowCount(this.releases)) invalidRange("Invalid release");
        return rowAt(this.releases, index);
    }

    count(): uint32 { return rowCount(this.ranges); }

    projectOrders(instance: mut<Instance>, syntax: Syntax, reports: mut<Reports>): boolean {
        const where = syntax.span(syntax.definition(this.declaration.position));
        if (!reports.admitWork(chargeSpecialization, rowCount(this.ranges), where)) return false;
        for (let index: uint32 = 0; index < rowCount(this.ranges); index += 1) {
            const exits = rowAt(this.ranges, index);
            if (exits === null) continue;
            const slots = exits.cleanup();
            if (slots === null) continue;
            if (!reports.admitWork(chargeSpecialization, slots.count(), syntax.span(exits.block))) return false;
            instance.projectOrder(exits.block, slots);
        }
        return true;
    }

    openStream(this: mut<CheckedScopes>): ExitStreamId {
        const stream = new ExitStreamId(rowCount(this.streams));
        appendRow(this.streams, createList<Completion>());
        return stream;
    }

    streamCount(): uint32 { return rowCount(this.streams); }

    restart(this: mut<CheckedScopes>, loop: ExitStreamId, mark: uint32): void {
        if (loop.index() >= mark || mark > rowCount(this.streams)) throw new Error("Crossed loop stream");
        while (rowCount(this.streams) > mark) popRow(this.streams);
        replaceRow(this.streams, loop.index(), createList<Completion>());
    }

    record(this: mut<CheckedScopes>, stream: ExitStreamId, exit: Completion): void {
        appendRow(editRow(this.streams, stream.index()), exit);
    }

    terminalCount(stream: ExitStreamId): uint32 { return rowCount(rowAt(this.streams, stream.index())); }

    terminal(stream: ExitStreamId, position: uint32): Completion {
        return rowAt(rowAt(this.streams, stream.index()), position);
    }

    exit(range: ScopeExits, position: uint32): Completion {
        if (!isUint32(position) || position >= range.exitCount()) invalidRange("Invalid exit");
        const index = range.first + position;
        return index === range.after ? new Completion(exitNormal, range.block, null) : this.terminal(range.stream, index);
    }

    store(this: mut<CheckedScopes>, scope: ScopeId, block: NodeId, first: uint32, stream: ExitStreamId,
        normal: boolean, cleanups: owned<NodeList | null>): void {
        if (scope.position < this.first().position) throw new Error("Scope before declaration");
        const slot = scope.position - this.first().position;
        while (rowCount(this.ranges) <= slot) appendRow<ScopeExits | null>(this.ranges, null);
        if (rowAt(this.ranges, slot) !== null) throw new Error("Repeated scope completion");
        const after = this.terminalCount(stream);
        replaceRow<ScopeExits | null>(this.ranges, slot, new ScopeExits(block, first, after, stream, normal, move(cleanups)));
    }

    rewind(this: mut<CheckedScopes>, syntax: Syntax, bindings: Bindings, loop: NodeId, releases: uint32): void {
        while (this.releases !== null && rowCount(this.releases) > releases) {
            if (this.bySite === null) throw new Error("Missing release index");
            this.bySite.pop();
            popRow(this.releases);
        }
        const start = legacyLoopTest(syntax, loop) ?? legacyLoopStep(syntax, loop) ?? legacyLoopBody(syntax, loop);
        const end = syntax.subtreeEnd(loop);
        for (let position = start.position; position < end; position += 1) {
            const node = new Id<Node>(position);
            const kind = legacyKind(syntax, node);
            if (!kind.same(formBlock) && !kind.same(formFor)) continue;
            const slot = bindings.scopeOf(node).position - this.first().position;
            if (slot < rowCount(this.ranges)) replaceRow<ScopeExits | null>(this.ranges, slot, null);
        }
    }

    exitPosition(scope: ScopeId): uint32 | null {
        if (this.firstScope === null || scope.position < this.firstScope.position) return null;
        const slot = scope.position - this.firstScope.position;
        return slot < rowCount(this.ranges) && rowAt(this.ranges, slot) !== null ? slot : null;
    }

    rangeAt(position: owned<uint32>): borrow<ScopeExits> {
        const range = rowAt(this.ranges, position);
        if (range === null) throw new Error("Missing scope exits");
        return range;
    }

    exits(scope: owned<ScopeId>): borrow<ScopeExits> {
        const position = this.exitPosition(scope);
        if (position === null) throw new Error("Missing scope");
        return this.rangeAt(position);
    }

}

export class ScopeTableId implements ImplicitlyCopyable {
    private readonly position: uint32 | null;

    constructor(position: uint32 | null) {
        this.position = position;
    }

    current(): boolean { return this.position === null; }

    index(): uint32 {
        if (this.position === null) throw new Error("Unpublished scope inventory");
        return this.position;
    }
}
