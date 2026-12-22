import { TypeApplication, GroupedType, UnionType, FunctionType } from "../syntax/type-syntax.js";
import { typeNameRole } from "../syntax/leaves.js";
import { Identifier } from "../syntax/production.js";
import { contractClass, contractInterface } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, TypeAlias, Field } from "../syntax/declaration.js";
import { LoanPath, type OriginLayouts, mutableMode, readMode, valueMode, commonOrigin, leafOrigin,
    subtreeOrigin, type ResultMode } from "../types/origins.js";
import { is, move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { type TypeBinder, typeSource } from "../names/symbol.js";
import { libraryFixedArray } from "../names/standard.js";
import { type DeclarationList, type DeclarationId, type Declaration } from "../names/declaration.js";
import { IdList } from "../base/id-list.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import type { Bindings } from "../names/scopes.js";
import { type NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { editLast } from "../base/stack.js";
import type { Syntax } from "../syntax/tree.js";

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
            const declaration = syntax.production(definition);
            if (is<Aggregate>(declaration) && declaration.role.same(contractClass) && declaration.header.parameters === null) {
                empty.insert(scope.owner.position, 0, 0);
            }
        }
    }

    next(this: mut<Traversal>, syntax: Syntax, bindings: Bindings, empty: mut<PairIndex | null>): Cursor {
        const cursor = popRow(this.pending);
        if (this.fields !== null) this.fields.truncate(cursor.depth);
        if (cursor.field !== null) {
            if (this.fields === null) this.fields = new IdList<Declaration>();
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

function descend(syntax: Syntax, bindings: Bindings, owner: DeclarationId, actuals: uint32 | null,
    opaque: boolean, walk: mut<Traversal>, reports: mut<Reports>): boolean {
    if (bindings.hasReferenceDecorator(owner)) return true;
    const root = bindings.definition(owner);
    const limit = bindings.count();
    const first = owner.position + 1;
    let end = first;
    while (end < limit && syntax.belongsTo(end, owner.position)) {
        if (!reports.admitWork(chargeHeaders, 1, syntax.span(root))) return false;
        end += 1;
    }
    while (end > first) {
        end -= 1;
        const field = bindings.declarationAt(end);
        const definition = bindings.definition(field);
        const data = syntax.production(definition);
        if (!is<Field>(data)) continue;
        walk.visit(data.annotation.of(definition), field, actuals, opaque);
    }
    return true;
}

// Only layout discovery memoizes closed, path-free classes.
export function loanPaths(syntax: Syntax, bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null,
    layouts: OriginLayouts, reports: mut<Reports>): List<LoanPath> | null {
    let empty: PairIndex | null = null;
    return collectPaths(syntax, bindings, annotation, constructing, layouts, empty, reports);
}

function collectPaths(syntax: Syntax, bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null,
    layouts: OriginLayouts, empty: mut<PairIndex | null>, reports: mut<Reports>): List<LoanPath> | null {
    let result = createList<LoanPath>();
    let walk = new Traversal();
    if (constructing === null) walk.visit(annotation, null, null, false);
    else if (layouts.empty(constructing)) return move(result);
    else if (!descend(syntax, bindings, constructing, null, false, walk, reports)) return null;
    const site = syntax.span(annotation);
    while (walk.more()) {
        if (!reports.admitWork(chargeHeaders, 1, site)) return null;
        const cursor = walk.next(syntax, bindings, empty);
        const node = cursor.node;
        const kind = syntax.production(node);
        const actuals = cursor.actuals;
        if (is<GroupedType>(kind)) {
            walk.visit(syntax.child(node, 0), null, actuals, cursor.opaque);
            continue;
        }
        if (is<UnionType>(kind)) {
            const count = syntax.childCount(node);
            if (!reports.admitWork(chargeHeaders, count, site)) return null;
            for (let index = count; index > 0; index -= 1) walk.visit(syntax.child(node, index - 1), null, actuals, true);
            continue;
        }
        let access: ResultMode = valueMode;
        let generic = false;
        let slot: uint32 | null = null;
        if ((is<Identifier>(kind) && kind.role.same(typeNameRole)) || is<TypeApplication>(kind)) {
            const head = (is<Identifier>(kind) && kind.role.same(typeNameRole)) ? node : syntax.child(node, 0);
            const target = bindings.sourceType(head);
            const role = bindings.coreType(head);
            if (target !== null) {
                const declaration = syntax.production(typeSource(target).site);
                if (is<TypeBinder>(target)) {
                    generic = true;
                    if (constructing !== null && typeSource(target).owner.position === constructing.position && (is<Identifier>(kind) && kind.role.same(typeNameRole))) {
                        slot = target.position;
                    }
                    let scope = walk.scope(actuals);
                    while (scope !== null && scope.owner.position !== typeSource(target).owner.position) {
                        if (!reports.admitWork(chargeHeaders, 1, site)) return null;
                        scope = walk.scope(scope.outer);
                    }
                    if (scope !== null && (is<Identifier>(kind) && kind.role.same(typeNameRole)) && syntax.childCount(scope.application) > target.position + 1) {
                        walk.visit(syntax.child(scope.application, target.position + 1), null, scope.outer, cursor.opaque);
                        continue;
                    }
                } else if (!is<Aggregate>(declaration) || !declaration.role.same(contractInterface)) {
                    if (layouts.empty(typeSource(target).owner) || (empty !== null && empty.lookup(typeSource(target).owner.position, 0) !== null)) continue;
                    let recursive = false;
                    for (let scope = walk.scope(actuals); scope !== null; scope = walk.scope(scope.outer)) {
                        if (!reports.admitWork(chargeHeaders, 1, site)) return null;
                        if (scope.owner.position === typeSource(target).owner.position) {
                            recursive = true;
                            break;
                        }
                    }
                    if (recursive) {
                        walk.leaves += 1;
                        continue;
                    }
                    const scope = walk.enter(typeSource(target).owner, node, actuals);
                    if (is<TypeAlias>(declaration)) {
                        walk.visit(declaration.target.of(typeSource(target).site), null, scope, cursor.opaque);
                    } else if (!descend(syntax, bindings, typeSource(target).owner, scope, cursor.opaque, walk, reports)) return null;
                    continue;
                }
            } else if (role !== null && (role.isBorrowAccess() || role.isMutableAccess())) {
                access = role.isMutableAccess() ? mutableMode : readMode;
            } else if (role !== null && (role.isOriginContract() || role.isOwnedAccess())
                || (role !== null && role.isCollection() && role.denotes(libraryFixedArray))) {
                if (syntax.childCount(node) > 1) {
                    walk.visit(syntax.child(node, 1), null, actuals, cursor.opaque || role.isCollection());
                }
                continue;
            } else continue;
        } else if (!is<FunctionType>(kind)) continue;
        if (!reports.admitWork(chargeHeaders, walk.depth(), site)) return null;
        walk.leaves += 1;
        let fields = new IdList<Declaration>();
        for (let i: uint32 = 0; i < walk.depth(); i += 1) fields.append(walk.field(i));
        if (cursor.opaque && rowCount(result) !== 0 && editLast(result).merge(fields, access)) continue;
        const shape = cursor.opaque ? commonOrigin : generic ? subtreeOrigin : access.value() ? commonOrigin : leafOrigin;
        appendRow(result, new LoanPath(move(fields), access, shape, shape.subtree() ? slot : null));
    }
    walk.close(0, syntax, bindings, empty);
    return move(result);
}

// Classify the declared paths before any aliases or callable signatures
// can be substituted. No concrete type IDs are retained across trials.
export function declareLayouts(bindings: Bindings, layouts: mut<OriginLayouts>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    let empty: PairIndex | null = new PairIndex();
    for (let end = bindings.count(); end > 0; end -= 1) {
        const owner = bindings.declarationAt(end - 1);
        const definition = bindings.definition(owner);
        if (is<Field>(syntax.production(definition))) {
            const parent = bindings.parent(owner);
            if (parent !== null) layouts.field(owner, parent);
        }
        const aggregate = syntax.production(definition);
        if (!is<Aggregate>(aggregate) || !aggregate.role.same(contractClass)) continue;
        if (bindings.fieldCount(owner) === 0 || bindings.hasReferenceDecorator(owner) || (empty !== null && empty.lookup(owner.position, 0) !== null)) {
            layouts.markEmpty(owner);
            continue;
        }
        const paths = collectPaths(syntax, bindings, definition, owner, layouts, empty, reports);
        if (paths === null) return false;
        if (rowCount(paths) === 0) layouts.markEmpty(owner);
        else layouts.record(owner, move(paths));
    }
    return true;
}
