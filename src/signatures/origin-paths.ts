import { type borrow, is, move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { ArrayType, TypeApplication, GroupedType, UnionType, FunctionType, TypeSequence } from "../syntax/type-syntax.js";
import { declaredStep, type LoanStep, namedStep, type StepId, type StepList } from "../types/steps.js";
import type { Types } from "../types/formation.js";
import { FieldNames } from "../types/records.js";
import { typeNameRole } from "../syntax/leaves.js";
import { Identifier } from "../syntax/production.js";
import { classRole, contractInterface, sequenceRecord } from "../syntax/declaration-roles.js";
import { Contract as Aggregate, TypeAlias, Field } from "../syntax/declaration.js";
import { LoanPath, type OriginLayouts, mutableMode, readMode, valueMode, commonOrigin, leafOrigin,
    subtreeOrigin, type OriginExtent, type ResultMode } from "../types/origins.js";
import { type TypeBinder, typeSource } from "../names/symbol.js";
import { type DeclarationId, nameId, spelling } from "../names/declaration.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import type { Bindings } from "../names/scopes.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Reports } from "../diagnostics/reports.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { editLast } from "../base/stack.js";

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

class Depth implements ImplicitlyCopyable {
    readonly fields: uint32;
    readonly scopes: uint32;

    constructor(fields: uint32, scopes: uint32) {
        this.fields = fields;
        this.scopes = scopes;
    }
}

class Cursor implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly depth: Depth;
    readonly step: StepId | null;
    readonly actuals: uint32 | null;
    readonly opaque: boolean;

    constructor(node: NodeId, depth: Depth, step: StepId | null, actuals: uint32 | null, opaque: boolean) {
        this.node = node;
        this.depth = depth;
        this.step = step;
        this.actuals = actuals;
        this.opaque = opaque;
    }
}

class Traversal {
    private pending: List<Cursor>;
    private scopes: List<Arguments> | null;
    private scopeCount: uint32;
    private fields: StepList | null;
    leaves: uint32;

    constructor() {
        this.pending = createList<Cursor>();
        this.scopes = null;
        this.scopeCount = 0;
        this.fields = null;
        this.leaves = 0;
    }

    visit(this: mut<Traversal>, node: NodeId, step: StepId | null, actuals: uint32 | null, opaque: boolean): void {
        const depth = new Depth(this.depth(), this.scopeCount);
        appendRow(this.pending, new Cursor(node, depth, opaque ? null : step, actuals, opaque));
    }

    depth(): uint32 { return this.fields === null ? 0 : this.fields.count(); }

    step(index: uint32): StepId {
        if (this.fields === null) throw new Error("Missing origin path");
        return this.fields.at(index);
    }

    more(): boolean { return rowCount(this.pending) !== 0; }

    // Only a closed declaration with no contributed path can be skipped
    // at a sibling. An opaque merge still counts as a contribution.
    close(this: mut<Traversal>, depth: uint32, bindings: Bindings, empty: mut<PairIndex | null>): void {
        const syntax = bindings.syntax();
        if (empty === null || this.scopes === null) return;
        while (this.scopeCount > depth) {
            this.scopeCount -= 1;
            const scope = rowAt(this.scopes, this.scopeCount);
            if (scope.start !== this.leaves) continue;
            const definition = bindings.definition(scope.owner);
            const declaration = syntax.production(definition);
            if (is<Aggregate>(declaration) && classRole(declaration.role) && declaration.header.parameters === null) {
                empty.insert(scope.owner.position, 0, 0);
            }
        }
    }

    next(this: mut<Traversal>, bindings: Bindings, empty: mut<PairIndex | null>): Cursor {
        const cursor = popRow(this.pending);
        if (this.fields !== null) this.fields.truncate(cursor.depth.fields);
        if (cursor.step !== null) {
            if (this.fields === null) this.fields = new IdList<LoanStep>();
            this.fields.append(cursor.step);
        }
        this.close(cursor.depth.scopes, bindings, empty);
        this.scopeCount = cursor.depth.scopes;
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

class Leaf implements ImplicitlyCopyable {
    readonly access: ResultMode;
    readonly extent: OriginExtent;
    readonly slot: uint32 | null;

    constructor(access: ResultMode, extent: OriginExtent, slot: uint32 | null) {
        this.access = access;
        this.extent = extent;
        this.slot = slot;
    }
}

class PathRequest {
    readonly bindings: borrow<Bindings, bindings>;
    readonly annotation: NodeId;
    readonly constructing: DeclarationId | null;
    readonly layouts: borrow<OriginLayouts, layouts>;

    constructor(bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null, layouts: OriginLayouts) {
        this.bindings = bindings;
        this.annotation = annotation;
        this.constructing = constructing;
        this.layouts = layouts;
    }

    descend(owner: DeclarationId, actuals: uint32 | null, opaque: boolean, walk: mut<Traversal>, reports: mut<Reports>): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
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
            walk.visit(data.annotation.of(definition), declaredStep(field), actuals, opaque);
        }
        return true;
    }

    // The fields of a record type in the order of their positions.
    fields(cursor: Cursor, walk: mut<Traversal>, reports: mut<Reports>): boolean {
        const syntax = this.bindings.syntax();
        const names = this.layouts.sites.at(cursor.node);
        if (names === null) return true;
        if (!reports.admitWork(chargeHeaders, names.count, syntax.span(this.annotation))) return false;
        for (let position = names.count; position > 0; position -= 1) {
            const field = syntax.child(cursor.node, this.layouts.sites.written(cursor.node, position - 1));
            walk.visit(syntax.child(field, 1), namedStep(names, position - 1), cursor.actuals, cursor.opaque);
        }
        return true;
    }

    follow(cursor: Cursor, head: NodeId, walk: mut<Traversal>, empty: PairIndex | null, reports: mut<Reports>): Leaf | null {
        const bindings: borrow<Bindings> = this.bindings;
        const layouts: borrow<OriginLayouts> = this.layouts;
        const syntax = bindings.syntax();
        const site = syntax.span(this.annotation);
        const constructing = this.constructing;
        const node = cursor.node;
        const kind = syntax.production(node);
        const actuals = cursor.actuals;
        const target = bindings.sourceType(head);
        const role = bindings.coreType(head);
        if (target !== null) {
            const declaration = syntax.production(typeSource(target).site);
            if (is<TypeBinder>(target)) {
                let slot: uint32 | null = null;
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
                    return null;
                }
                return new Leaf(valueMode, subtreeOrigin, slot);
            } else if (!is<Aggregate>(declaration) || !declaration.role.same(contractInterface)) {
                if (layouts.empty(typeSource(target).owner) || (empty !== null && empty.lookup(typeSource(target).owner.position, 0) !== null)) return null;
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
                    return null;
                }
                const scope = walk.enter(typeSource(target).owner, node, actuals);
                if (is<TypeAlias>(declaration)) {
                    walk.visit(declaration.target.of(typeSource(target).site), null, scope, cursor.opaque);
                } else if (!this.descend(typeSource(target).owner, scope, cursor.opaque, walk, reports)) return null;
                return null;
            }
            return new Leaf(valueMode, commonOrigin, null);
        }
        if (role !== null && (role.isBorrowAccess() || role.isMutableAccess())) {
            return new Leaf(role.isMutableAccess() ? mutableMode : readMode, leafOrigin, null);
        } else if (role !== null && (role.isOriginContract() || role.isOwnedAccess()) && syntax.childCount(node) > 1) {
            walk.visit(syntax.child(node, 1), null, actuals, cursor.opaque);
        }
        return null;
    }
}

// Only layout discovery memoizes closed, path-free classes.
export function loanPaths(bindings: Bindings, annotation: NodeId, constructing: DeclarationId | null,
    layouts: OriginLayouts, reports: mut<Reports>): List<LoanPath> | null {
    let empty: PairIndex | null = null;
    return collectPaths(new PathRequest(bindings, annotation, constructing, layouts), empty, reports);
}

function collectPaths(request: PathRequest, empty: mut<PairIndex | null>, reports: mut<Reports>): List<LoanPath> | null {
    const bindings: borrow<Bindings> = request.bindings;
    const syntax = bindings.syntax();
    const annotation = request.annotation;
    const constructing = request.constructing;
    let result = createList<LoanPath>();
    let walk = new Traversal();
    if (constructing === null) walk.visit(annotation, null, null, false);
    else if (request.layouts.empty(constructing)) return move(result);
    else if (!request.descend(constructing, null, false, walk, reports)) return null;
    const site = syntax.span(annotation);
    while (walk.more()) {
        if (!reports.admitWork(chargeHeaders, 1, site)) return null;
        const cursor = walk.next(bindings, empty);
        const node = cursor.node;
        const kind = syntax.production(node);
        const actuals = cursor.actuals;
        if (is<GroupedType>(kind)) {
            walk.visit(syntax.child(node, 0), null, actuals, cursor.opaque);
            continue;
        }
        if (is<ArrayType>(kind)) {
            walk.visit(kind.element.of(node), null, actuals, true);
            continue;
        }
        if (is<UnionType>(kind)) {
            const count = syntax.childCount(node);
            if (!reports.admitWork(chargeHeaders, count, site)) return null;
            for (let index = count; index > 0; index -= 1) walk.visit(syntax.child(node, index - 1), null, actuals, true);
            continue;
        }
        if (is<TypeSequence>(kind)) {
            if (!request.fields(cursor, walk, reports)) return null;
            continue;
        }
        let leaf: Leaf | null = null;
        if ((is<Identifier>(kind) && kind.role.same(typeNameRole)) || is<TypeApplication>(kind)) {
            const head = is<TypeApplication>(kind) ? kind.head.of(node) : node;
            leaf = request.follow(cursor, head, walk, empty, reports);
            if (reports.stopped()) return null;
        } else if (is<FunctionType>(kind)) leaf = new Leaf(valueMode, commonOrigin, null);
        if (leaf === null) continue;
        if (!reports.admitWork(chargeHeaders, walk.depth(), site)) return null;
        walk.leaves += 1;
        let fields = new IdList<LoanStep>();
        for (let i: uint32 = 0; i < walk.depth(); i += 1) fields.append(walk.step(i));
        if (cursor.opaque && rowCount(result) !== 0 && editLast(result).merge(fields, leaf.access)) continue;
        const shape = cursor.opaque ? commonOrigin : leaf.extent;
        appendRow(result, new LoanPath(move(fields), leaf.access, shape, shape.subtree() ? leaf.slot : null));
    }
    walk.close(0, bindings, empty);
    return move(result);
}

// The names of all record types, which the steps through them refer to. One with a name twice has a finding already.
function declareRecords(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let position: uint32 = 0; position < syntax.count(); position += 1) {
        const node = new Id<Node>(position);
        const data = syntax.production(node);
        if (!is<TypeSequence>(data) || !data.role.same(sequenceRecord) || bindings.originTerm(node)) continue;
        let names = new FieldNames();
        let known = new PairIndex();
        let distinct = true;
        for (let slot: uint32 = 0; slot < syntax.childCount(node); slot += 1) {
            const name = syntax.child(syntax.child(node, slot), 0);
            if (known.insert(nameId(syntax, name).position, 0, slot) !== null) distinct = false;
            names.append(spelling(syntax, name));
        }
        if (distinct && !types.declareRecord(node, names, reports, syntax.span(node))) return false;
    }
    return true;
}

// Classify the declared paths before any aliases or callable signatures
// can be substituted. No concrete type IDs are retained across trials.
export function declareLayouts(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): boolean {
    if (!declareRecords(bindings, types, reports)) return false;
    let layouts: mut<OriginLayouts> = types.layouts;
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
        if (!is<Aggregate>(aggregate) || !classRole(aggregate.role)) continue;
        if (bindings.fieldCount(owner) === 0 || bindings.hasReferenceDecorator(owner) || (empty !== null && empty.lookup(owner.position, 0) !== null)) {
            layouts.markEmpty(owner);
            continue;
        }
        const paths = collectPaths(new PathRequest(bindings, definition, owner, layouts), empty, reports);
        if (paths === null) return false;
        if (rowCount(paths) === 0) layouts.markEmpty(owner);
        else layouts.record(owner, move(paths));
    }
    return true;
}
