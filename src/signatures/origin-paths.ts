import { chargeHeaders } from "../model/charges.js";
import { formClass, formField, formFunctionType, formGroupedType, formInterface, formTypeAlias, formTypeApplication,
    formTypeName, formUnionType } from "../syntax/forms.js";
import { DeclarationList } from "../model/id-lists.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId } from "../model/ids.js";
import type { Reports } from "../model/issues.js";
import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { OriginLayouts } from "../types/origin-projection.js";
import { PairIndex } from "../platform/pair-index.js";
import { editLast } from "../platform/stack.js";
import type { Syntax } from "../syntax/tree.js";
import { mutableMode, readMode, valueMode, commonOrigin, leafOrigin, subtreeOrigin, type OriginExtent, type ResultMode } from "../types/origins.js";

class Arguments implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    readonly outer: uint32 | null;
    readonly start: uint32;

    constructor(owner: DeclarationId, application: NodeId, outer: uint32 | null, start: uint32) {
        this.start = start;
        this.owner = owner;
        this.application = application;
        this.outer = outer;
    }
}

class Cursor implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly depth: uint32;
    readonly field: DeclarationId | null;
    readonly actuals: uint32 | null;
    readonly scopeCount: uint32;
    readonly opaque: boolean;

    constructor(node: NodeId, depth: uint32, field: DeclarationId | null, actuals: uint32 | null,
        scopeCount: uint32, opaque: boolean) {
        this.node = node;
        this.depth = depth;
        this.field = field;
        this.actuals = actuals;
        this.scopeCount = scopeCount;
        this.opaque = opaque;
    }
}

class Traversal {
    private pending: List<Cursor>;
    private scopes: List<Arguments> | null;
    private scopeCount: uint32;
    private fields: DeclarationList | null;
    leaves: uint32;

    constructor() {
        this.pending = createList<Cursor>();
        this.scopes = null;
        this.scopeCount = 0;
        this.fields = null;
        this.leaves = 0;
    }

    visit(this: mut<Traversal>, node: NodeId, field: DeclarationId | null, actuals: uint32 | null, opaque: boolean): void {
        const depth = this.depth();
        appendRow(this.pending, new Cursor(node, depth, opaque ? null : field, actuals, this.scopeCount, opaque));
    }

    depth(): uint32 { return this.fields === null ? 0 : this.fields.count(); }

    field(index: uint32): DeclarationId {
        if (this.fields === null) throw new Error("Missing origin path");
        return this.fields.at(index);
    }

    more(): boolean { return rowCount(this.pending) !== 0; }

    // Only a closed declaration with no contributed path can be skipped
    // at a sibling. An opaque merge still counts as a contribution.
    close(this: mut<Traversal>, depth: uint32, syntax: Syntax, bindings: Bindings, empty: mut<PairIndex | null>): void {
        if (empty === null || this.scopes === null) return;
        while (this.scopeCount > depth) {
            this.scopeCount -= 1;
            const scope = rowAt(this.scopes, this.scopeCount);
            if (scope.start !== this.leaves) continue;
            const definition = bindings.definition(scope.owner);
            if (syntax.kind(definition).same(formClass) && syntax.typeParameterCount(definition) === 0) {
                empty.insert(scope.owner.index(), 0, 0);
            }
        }
    }

    next(this: mut<Traversal>, syntax: Syntax, bindings: Bindings, empty: mut<PairIndex | null>): Cursor {
        const cursor = popRow(this.pending);
        if (this.fields !== null) this.fields.truncate(cursor.depth);
        if (cursor.field !== null) {
            if (this.fields === null) this.fields = new DeclarationList();
            this.fields.append(cursor.field);
        }
        this.close(cursor.scopeCount, syntax, bindings, empty);
        this.scopeCount = cursor.scopeCount;
        return cursor;
    }

    // An actual may use an outer scope while siblings still need the inner rows.
    enter(this: mut<Traversal>, owner: DeclarationId, application: NodeId, outer: uint32 | null): uint32 {
        if (this.scopes === null) this.scopes = createList<Arguments>();
        const index = this.scopeCount;
        const scope = new Arguments(owner, application, outer, this.leaves);
        if (index === rowCount(this.scopes)) appendRow(this.scopes, scope);
        else replaceRow(this.scopes, index, scope);
        this.scopeCount += 1;
        return index;
    }

    scope(index: uint32 | null): Arguments | null {
        if (index === null) return null;
        if (this.scopes === null || index >= this.scopeCount) throw new Error("Missing origin application");
        return rowAt(this.scopes, index);
    }
}

export class LoanPath {
    readonly fields: DeclarationList;
    access: ResultMode;
    shape: OriginExtent;
    readonly slot: uint32 | null;

    constructor(walk: Traversal, access: ResultMode, shape: OriginExtent, slot: uint32 | null) {
        this.slot = slot;
        this.shape = shape;
        this.access = access;
        let path = new DeclarationList();
        for (let i: uint32 = 0; i < walk.depth(); i += 1) path.append(walk.field(i));
        this.fields = move(path);
    }

    merge(this: mut<LoanPath>, walk: Traversal, access: ResultMode): boolean {
        if (this.fields.count() !== walk.depth()) return false;
        for (let i: uint32 = 0; i < walk.depth(); i += 1) {
            if (this.fields.at(i).index() !== walk.field(i).index()) return false;
        }
        if (access.mutable() || (access.read() && this.access.value())) {
            this.access = access;
            this.shape = commonOrigin;
        }
        return true;
    }
}

function descend(syntax: Syntax, bindings: Bindings, owner: DeclarationId, actuals: uint32 | null,
    opaque: boolean, walk: mut<Traversal>, reports: mut<Reports>): boolean {
    if (bindings.hasReferenceDecorator(owner)) return true;
    const root = bindings.definition(owner);
    const limit = bindings.count();
    const first = owner.index() + 1;
    let end = first;
    while (end < limit && syntax.belongsTo(end, owner.index())) {
        if (!reports.admitWork(chargeHeaders.work, 1, syntax.span(root))) return false;
        end += 1;
    }
    while (end > first) {
        end -= 1;
        const field = bindings.declarationAt(end);
        const definition = bindings.definition(field);
        if (!syntax.kind(definition).same(formField)) continue;
        walk.visit(syntax.fieldType(definition), field, actuals, opaque);
    }
    return true;
}

export function loanPaths(syntax: Syntax, bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null,
    layouts: OriginLayouts, empty: mut<PairIndex | null>, reports: mut<Reports>): List<LoanPath> | null {
    let result = createList<LoanPath>();
    let walk = new Traversal();
    if (constructing === null) walk.visit(annotation, null, null, false);
    else if (layouts.empty(constructing)) return move(result);
    else if (!descend(syntax, bindings, constructing, null, false, walk, reports)) return null;
    const site = syntax.span(annotation);
    while (walk.more()) {
        if (!reports.admitWork(chargeHeaders.work, 1, site)) return null;
        const cursor = walk.next(syntax, bindings, empty);
        const node = cursor.node;
        const kind = syntax.kind(node);
        const actuals = cursor.actuals;
        if (kind.same(formGroupedType)) {
            walk.visit(syntax.child(node, 0), null, actuals, cursor.opaque);
            continue;
        }
        if (kind.same(formUnionType)) {
            const count = syntax.childCount(node);
            if (!reports.admitWork(chargeHeaders.work, count, site)) return null;
            for (let index = count; index > 0; index -= 1) walk.visit(syntax.child(node, index - 1), null, actuals, true);
            continue;
        }
        let access: ResultMode = valueMode;
        let generic = false;
        let slot: uint32 | null = null;
        if (kind.same(formTypeName) || kind.same(formTypeApplication)) {
            const head = kind.same(formTypeName) ? node : syntax.child(node, 0);
            const target = bindings.sourceType(head);
            const role = bindings.coreType(head);
            if (target !== null) {
                if (target.position !== null) {
                    generic = true;
                    if (constructing !== null && target.owner.index() === constructing.index() && kind.same(formTypeName)) {
                        slot = target.position;
                    }
                    let scope = walk.scope(actuals);
                    while (scope !== null && scope.owner.index() !== target.owner.index()) {
                        if (!reports.admitWork(chargeHeaders.work, 1, site)) return null;
                        scope = walk.scope(scope.outer);
                    }
                    if (scope !== null && kind.same(formTypeName) && syntax.childCount(scope.application) > target.position + 1) {
                        walk.visit(syntax.child(scope.application, target.position + 1), null, scope.outer, cursor.opaque);
                        continue;
                    }
                } else if (!syntax.kind(target.site).same(formInterface)) {
                    if (layouts.empty(target.owner) || (empty !== null && empty.lookup(target.owner.index(), 0) !== null)) continue;
                    let recursive = false;
                    for (let scope = walk.scope(actuals); scope !== null; scope = walk.scope(scope.outer)) {
                        if (!reports.admitWork(chargeHeaders.work, 1, site)) return null;
                        if (scope.owner.index() === target.owner.index()) {
                            recursive = true;
                            break;
                        }
                    }
                    if (recursive) {
                        walk.leaves += 1;
                        continue;
                    }
                    const scope = walk.enter(target.owner, node, actuals);
                    if (syntax.kind(target.site).same(formTypeAlias)) {
                        walk.visit(syntax.aliasTarget(target.site), null, scope, cursor.opaque);
                    } else if (!descend(syntax, bindings, target.owner, scope, cursor.opaque, walk, reports)) return null;
                    continue;
                }
            } else if (role !== null && (role.isBorrowAccess() || role.isMutableAccess())) {
                access = role.isMutableAccess() ? mutableMode : readMode;
            } else if (role !== null && (role.isOriginContract() || role.isOwnedAccess())
                || (role !== null && role.isCollection() && role.name === "FixedArray")) {
                if (syntax.childCount(node) > 1) {
                    walk.visit(syntax.child(node, 1), null, actuals, cursor.opaque || role.isCollection());
                }
                continue;
            } else continue;
        } else if (!kind.same(formFunctionType)) continue;
        if (!reports.admitWork(chargeHeaders.work, walk.depth(), site)) return null;
        walk.leaves += 1;
        if (cursor.opaque && rowCount(result) !== 0 && editLast(result).merge(walk, access)) continue;
        const shape = cursor.opaque ? commonOrigin : generic ? subtreeOrigin : access.value() ? commonOrigin : leafOrigin;
        appendRow(result, new LoanPath(walk, access, shape, shape.subtree() ? slot : null));
    }
    walk.close(0, syntax, bindings, empty);
    return move(result);
}

// Classify the declared paths before any aliases or callable signatures
// can be substituted. No concrete type IDs are retained across trials.
export function declareLayouts(bindings: Bindings, layouts: mut<OriginLayouts>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let empty = new PairIndex();
    for (let end = bindings.count(); end > 0; end -= 1) {
        const owner = bindings.declarationAt(end - 1);
        const definition = bindings.definition(owner);
        if (!syntax.kind(definition).same(formClass)) continue;
        if (bindings.fieldCount(owner) === 0 || bindings.hasReferenceDecorator(owner) || empty.lookup(owner.index(), 0) !== null) {
            layouts.markEmpty(owner);
            continue;
        }
        const paths = loanPaths(syntax, bindings, definition, owner, layouts, empty, reports);
        if (paths === null) return false;
        if (rowCount(paths) === 0) layouts.markEmpty(owner);
        for (let index: uint32 = 0; index < rowCount(paths); index += 1) {
            const path = rowAt(paths, index);
            layouts.record(owner, path.fields, path.slot);
        }
    }
    return true;
}
