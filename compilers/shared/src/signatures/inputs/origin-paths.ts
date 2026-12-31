import { type borrow, is, move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { ArrayType, TypeSequence, IntersectionType, UnionType } from "../../syntax/nodes/type-syntax.js";
import { declaredStep, type LoanStep, namedStep, type StepId, type StepList } from "../../types/domains/steps.js";
import type { Types } from "../../types/formation/formation.js";
import { expandOrigins } from "../../types/relations/origin-projection.js";
import { FieldNames } from "../../types/rows/records.js";
import { PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { classRole, sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import { Constructor, Contract as Aggregate, TypeAlias, Field } from "../../syntax/nodes/declaration.js";
import {
    LoanPath,
    type OriginLayouts,
    valueMode,
    commonOrigin,
    leafOrigin,
    type LoanContents,
    strongest,
    subtreeOrigin,
    type OriginExtent,
    type ResultMode,
} from "../../types/rows/origins.js";
import { typeSource } from "../../names/declarations/symbol.js";
import { type DeclarationId, nameId, spelling } from "../../names/declarations/declaration.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { appendRow, createList, popRow, replaceRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import {
    fieldMode,
    CertainLoan,
    declareContents,
    type DeclaredUse,
    givenAt,
    insideOf,
    meet,
    ParameterUse,
} from "./loan-contents.js";

class Arguments implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    readonly outer: uint32 | null;
    // What is read here is the default of a parameter, and not the inside of the declaration.
    readonly omitted: boolean;

    constructor(owner: DeclarationId, application: NodeId, outer: uint32 | null, omitted: boolean) {
        this.owner = owner;
        this.application = application;
        this.outer = outer;
        this.omitted = omitted;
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

    constructor(node: NodeId, depth: Depth, step: StepId | null, actuals: uint32 | null) {
        this.node = node;
        this.depth = depth;
        this.step = step;
        this.actuals = actuals;
    }
}

class Traversal {
    private pending: List<Cursor>;
    private scopes: List<Arguments> | null;
    private scopeCount: uint32;
    private fields: StepList | null;

    constructor() {
        this.pending = createList<Cursor>();
        this.scopes = null;
        this.scopeCount = 0;
        this.fields = null;
    }

    visit(this: mut<Traversal>, node: NodeId, step: StepId | null, actuals: uint32 | null): void {
        const depth = new Depth(this.depth(), this.scopeCount);
        appendRow(this.pending, new Cursor(node, depth, step, actuals));
    }

    depth(): uint32 {
        return this.fields === null ? 0 : this.fields.count();
    }

    step(index: uint32): StepId {
        if (this.fields === null) {
            throw new Error("Missing origin path");
        }
        return this.fields.at(index);
    }

    more(): boolean {
        return rowCount(this.pending) !== 0;
    }

    next(this: mut<Traversal>): Cursor {
        const cursor = popRow(this.pending);
        if (this.fields !== null) {
            this.fields.truncate(cursor.depth.fields);
        }
        if (cursor.step !== null) {
            if (this.fields === null) {
                this.fields = new IdList<LoanStep>();
            }
            this.fields.append(cursor.step);
        }
        this.scopeCount = cursor.depth.scopes;
        return cursor;
    }

    // An actual may use an outer scope while siblings still need the inner rows.
    enter(this: mut<Traversal>, scope: Arguments): uint32 {
        if (this.scopes === null) {
            this.scopes = createList<Arguments>();
        }
        const index = this.scopeCount;
        if (index === rowCount(this.scopes)) {
            appendRow(this.scopes, scope);
        } else {
            replaceRow(this.scopes, index, scope);
        }
        this.scopeCount += 1;
        return index;
    }

    scope(index: uint32 | null): Arguments | null {
        if (index === null) {
            return null;
        }
        if (this.scopes === null || index >= this.scopeCount) {
            throw new Error("Missing origin application");
        }
        return rowAt(this.scopes, index);
    }
}

// What stands at the end of a path.
class Leaf implements ImplicitlyCopyable {
    readonly access: ResultMode;
    readonly extent: OriginExtent;
    readonly slot: uint32 | null;
    readonly opaque: boolean;

    constructor(access: ResultMode, extent: OriginExtent, slot: uint32 | null, opaque: boolean) {
        this.access = access;
        this.extent = extent;
        this.slot = slot;
        this.opaque = opaque;
    }
}

// A type below a container, and the arguments that apply there.
class Below implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly actuals: uint32 | null;

    constructor(node: NodeId, actuals: uint32 | null) {
        this.node = node;
        this.actuals = actuals;
    }
}

class PathRequest {
    readonly bindings: borrow<Bindings, bindings>;
    readonly annotation: NodeId;
    // The class whose fields are asked for, or null for the annotation alone.
    readonly constructing: DeclarationId | null;
    // The layout of the class names its parameters at the ends of the paths.
    readonly naming: boolean;
    readonly layouts: borrow<OriginLayouts, layouts>;

    constructor(
        bindings: Bindings,
        annotation: NodeId,
        constructing: DeclarationId | null,
        naming: boolean,
        layouts: OriginLayouts,
    ) {
        this.bindings = bindings;
        this.annotation = annotation;
        this.constructing = constructing;
        this.naming = naming;
        this.layouts = layouts;
    }

    private site(): Span {
        return this.bindings.syntax().span(this.annotation);
    }

    descend(
        owner: DeclarationId,
        actuals: uint32 | null,
        walk: mut<Traversal>,
        paths: mut<List<LoanPath>>,
        reports: mut<Reports>,
    ): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const root = bindings.definition(owner);
        // A hidden argument has no field step. Its applied value is opaque,
        // just like a value held inside a container. A constructor names fields only.
        if (
            externalClass(syntax.production(root)) &&
            (actuals !== null || !is<Constructor>(syntax.production(this.annotation)))
        ) {
            const list = typeParameters(syntax, root);
            const use = walk.scope(actuals);
            for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
                if (!this.layouts.contents.hidden(owner, slot)) {
                    continue;
                }
                if (use === null) {
                    const leaf = new Leaf(valueMode, subtreeOrigin, this.naming ? slot : null, true);
                    if (!this.add(walk, leaf, paths, reports)) {
                        return false;
                    }
                } else {
                    const actual = this.given(use, syntax.child(list, slot), slot, walk);
                    if (actual !== null && !this.contents(actual, walk, paths, reports)) {
                        return false;
                    }
                }
            }
        }
        const limit = bindings.count();
        const first = owner.position + 1;
        let end = first;
        while (end < limit && syntax.belongsTo(end, owner.position)) {
            if (!reports.admitWork(chargeHeaders, 1, syntax.span(root))) {
                return false;
            }
            end += 1;
        }
        while (end > first) {
            end -= 1;
            const field = bindings.declarationAt(end);
            const definition = bindings.definition(field);
            const data = syntax.production(definition);
            if (!is<Field>(data)) {
                continue;
            }
            walk.visit(data.annotation.of(definition), declaredStep(field), actuals);
        }
        return true;
    }

    // The fields of a record type in the order of their positions.
    fields(cursor: Cursor, walk: mut<Traversal>, reports: mut<Reports>): boolean {
        const syntax = this.bindings.syntax();
        const names = this.layouts.sites.at(cursor.node);
        if (names === null) {
            return true;
        }
        if (!reports.admitWork(chargeHeaders, names.count, this.site())) {
            return false;
        }
        for (let position = names.count; position > 0; position -= 1) {
            const field = syntax.child(cursor.node, this.layouts.sites.written(cursor.node, position - 1));
            walk.visit(syntax.child(field, 1), namedStep(names, position - 1), cursor.actuals);
        }
        return true;
    }

    // The argument that stands for the parameter here, or null if it is open.
    private actual(
        use: ParameterUse,
        actuals: uint32 | null,
        walk: mut<Traversal>,
        reports: mut<Reports>,
    ): Below | null {
        const binder = use.binder;
        let scope = walk.scope(actuals);
        while (scope !== null && !scope.owner.same(typeSource(binder).owner)) {
            if (!reports.admitWork(chargeHeaders, 1, this.site())) {
                return null;
            }
            scope = walk.scope(scope.outer);
        }
        return use.applied || scope === null ? null : this.given(scope, binder.declaration.site, binder.position, walk);
    }

    // What stands for one parameter at a use. A default is read in a scope of the same use.
    private given(use: Arguments, binder: NodeId, slot: uint32, walk: mut<Traversal>): Below | null {
        const given = givenAt(this.bindings.syntax(), this.layouts, use.application, binder, slot);
        if (given === null) {
            return null;
        }
        return new Below(
            given.node,
            given.omitted ? walk.enter(new Arguments(use.owner, use.application, use.outer, true)) : use.outer,
        );
    }

    private slot(use: ParameterUse): uint32 | null {
        const constructing = this.constructing;
        const binder = use.binder;
        const own = this.naming && !use.applied && constructing !== null && typeSource(binder).owner.same(constructing);
        return own ? binder.position : null;
    }

    private inside(use: DeclaredUse, actuals: uint32 | null, walk: Traversal, reports: mut<Reports>): boolean | null {
        let scope = walk.scope(actuals);
        while (scope !== null && (scope.omitted || !scope.owner.same(use.owner))) {
            if (!reports.admitWork(chargeHeaders, 1, this.site())) {
                return null;
            }
            scope = walk.scope(scope.outer);
        }
        return scope !== null;
    }

    // The paths of the closed type that the name stands for in a text of `code`. Null for an open one.
    private closing(use: ParameterUse, node: NodeId): uint32 | null {
        return this.layouts.closing(use.applied ? node : typeSource(use.binder).site);
    }

    // What a closed type has inside, behind this place.
    private expand(closing: uint32, walk: Traversal, paths: mut<List<LoanPath>>, reports: mut<Reports>): boolean {
        const layouts: borrow<OriginLayouts> = this.layouts;
        for (let row: uint32 = 0; row < layouts.closedCount(closing); row += 1) {
            const path = layouts.closedPath(closing, row);
            if (!reports.admitWork(chargeHeaders, walk.depth() + path.fields.count(), this.site())) {
                return false;
            }
            let fields = new IdList<LoanStep>();
            for (let i: uint32 = 0; i < walk.depth(); i += 1) {
                fields.append(walk.step(i));
            }
            for (let i: uint32 = 0; i < path.fields.count(); i += 1) {
                fields.append(path.fields.at(i));
            }
            appendRow(paths, new LoanPath(move(fields), path.access, path.shape, null, false));
        }
        return true;
    }

    // Adds what is at this place, or goes on to what is inside of it. False if the work is not admitted.
    follow(cursor: Cursor, walk: mut<Traversal>, paths: mut<List<LoanPath>>, reports: mut<Reports>): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const node = cursor.node;
        const actuals = cursor.actuals;
        const data = syntax.production(node);
        if (is<ArrayType | IntersectionType>(data) || is<UnionType>(data) || insideOf(bindings, node) !== null) {
            return this.contents(new Below(node, actuals), walk, paths, reports);
        }
        if (is<TypeSequence>(data)) {
            return this.fields(cursor, walk, reports);
        }
        let parts = new IdList<Node>();
        const meeting = meet(bindings, this.layouts, node, parts);
        for (let position = parts.count(); position > 0; position -= 1) {
            walk.visit(parts.at(position - 1), null, actuals);
        }
        if (meeting === null) {
            return true;
        }
        if (is<CertainLoan>(meeting)) {
            const shape = meeting.access.value() ? commonOrigin : leafOrigin;
            return this.add(walk, new Leaf(meeting.access, shape, null, false), paths, reports);
        }
        if (is<ParameterUse>(meeting)) {
            const closing = this.closing(meeting, node);
            if (closing !== null) {
                return this.expand(closing, walk, paths, reports);
            }
            const actual = this.actual(meeting, actuals, walk, reports);
            if (reports.stopped()) {
                return false;
            }
            if (actual === null) {
                return this.add(walk, new Leaf(valueMode, subtreeOrigin, this.slot(meeting), false), paths, reports);
            }
            walk.visit(actual.node, null, actual.actuals);
            return true;
        }
        if (this.layouts.empty(meeting.owner)) {
            return true;
        }
        // A class that contains itself by value has a finding.
        const within = this.inside(meeting, actuals, walk, reports);
        if (within === null || within) {
            return within !== null;
        }
        const scope = walk.enter(new Arguments(meeting.owner, node, actuals, false));
        const definition = bindings.definition(meeting.owner);
        const declaration = syntax.production(definition);
        if (!is<TypeAlias>(declaration)) {
            return this.descend(meeting.owner, scope, walk, paths, reports);
        }
        walk.visit(declaration.target.of(definition), null, scope);
        return true;
    }

    // Everything in a container shares the path of the container. It has one row for a loan, or else one for each parameter.
    private contents(cursor: Below, walk: mut<Traversal>, paths: mut<List<LoanPath>>, reports: mut<Reports>): boolean {
        const bindings: borrow<Bindings> = this.bindings;
        const syntax = bindings.syntax();
        const contents: borrow<LoanContents> = this.layouts.contents;
        let loan: ResultMode | null = null;
        let unnamed = false;
        let slots = new PairIndex();
        let parts = new IdList<Node>();
        let pending = createList<Below>();
        appendRow(pending, cursor);
        while (rowCount(pending) !== 0) {
            if (!reports.admitWork(chargeHeaders, 1, this.site())) {
                return false;
            }
            const next = popRow(pending);
            parts.clear();
            const meeting = meet(bindings, this.layouts, next.node, parts);
            for (let position: uint32 = 0; position < parts.count(); position += 1) {
                appendRow(pending, new Below(parts.at(position), next.actuals));
            }
            if (meeting === null) {
                continue;
            }
            if (is<CertainLoan>(meeting)) {
                loan = strongest(loan ?? valueMode, meeting.access);
            } else if (is<ParameterUse>(meeting)) {
                const closing = this.closing(meeting, next.node);
                if (closing !== null) {
                    for (let row: uint32 = 0; row < this.layouts.closedCount(closing); row += 1) {
                        loan = strongest(loan ?? valueMode, this.layouts.closedPath(closing, row).access);
                    }
                    continue;
                }
                const actual = this.actual(meeting, next.actuals, walk, reports);
                if (reports.stopped()) {
                    return false;
                }
                const slot = this.slot(meeting);
                if (actual !== null) {
                    appendRow(pending, actual);
                } else if (slot === null) {
                    unnamed = true;
                } else {
                    slots.insert(slot, 0, 0);
                }
            } else {
                const owner = meeting.owner;
                const certain = contents.loan(owner);
                if (certain !== null) {
                    loan = strongest(loan ?? valueMode, certain);
                }
                if (contents.applied(owner)) {
                    unnamed = true;
                }
                const list = typeParameters(syntax, bindings.definition(owner));
                const use = new Arguments(owner, meeting.node, next.actuals, false);
                for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
                    const given = contents.parameter(owner, slot)
                        ? this.given(use, syntax.child(list, slot), slot, walk)
                        : null;
                    if (given !== null) {
                        appendRow(pending, given);
                    }
                }
            }
        }
        if (loan !== null) {
            return this.add(walk, new Leaf(loan, commonOrigin, null, true), paths, reports);
        }
        // The type of the whole container answers.
        if (unnamed) {
            return this.add(walk, new Leaf(valueMode, subtreeOrigin, null, true), paths, reports);
        }
        for (let row: uint32 = 0; row < slots.count(); row += 1) {
            if (!this.add(walk, new Leaf(valueMode, subtreeOrigin, slots.leftAt(row), true), paths, reports)) {
                return false;
            }
        }
        return true;
    }

    private add(walk: Traversal, leaf: Leaf, paths: mut<List<LoanPath>>, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeHeaders, walk.depth(), this.site())) {
            return false;
        }
        let fields = new IdList<LoanStep>();
        for (let i: uint32 = 0; i < walk.depth(); i += 1) {
            fields.append(walk.step(i));
        }
        appendRow(paths, new LoanPath(move(fields), leaf.access, leaf.extent, leaf.slot, leaf.opaque));
        return true;
    }
}

export function loanPaths(
    bindings: Bindings,
    annotation: NodeId,
    constructing: DeclarationId | null,
    layouts: OriginLayouts,
    reports: mut<Reports>,
): List<LoanPath> | null {
    return collectPaths(new PathRequest(bindings, annotation, constructing, false, layouts), reports);
}

// Notes what the closed type has inside for which this node stands. A static value and a constructor are no types of a value.
export function closeOrigins(
    types: mut<Types>,
    node: NodeId,
    type: TypeId,
    reports: mut<Reports>,
    site: Span,
): boolean {
    if (types.staticDomain(type) !== null || types.constructorArity(type) !== 0) {
        return true;
    }
    const paths = expandOrigins(types, type, true, reports, site);
    if (paths === null) {
        if (!reports.stopped()) {
            throw new Error("Missing origins of a closed type");
        }
        return false;
    }
    types.layouts.close(node, move(paths));
    return true;
}

function collectPaths(request: PathRequest, reports: mut<Reports>): List<LoanPath> | null {
    const constructing = request.constructing;
    let result = createList<LoanPath>();
    let walk = new Traversal();
    if (constructing === null) {
        walk.visit(request.annotation, null, null);
    } else if (request.layouts.empty(constructing)) {
        return move(result);
    } else if (!request.descend(constructing, null, walk, result, reports)) {
        return null;
    }
    const site = request.bindings.syntax().span(request.annotation);
    while (walk.more()) {
        if (!reports.admitWork(chargeHeaders, 1, site) || !request.follow(walk.next(), walk, result, reports)) {
            return null;
        }
    }
    return move(result);
}

// The names of all record types from this node on, which the steps through them refer to. One with a name twice has a finding
// already.
export function declareRecords(bindings: Bindings, types: mut<Types>, first: uint32, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    for (let position = first; position < syntax.count(); position += 1) {
        const node = new Id<Node>(position);
        const data = syntax.production(node);
        if (!is<TypeSequence>(data) || !data.role.same(sequenceRecord) || bindings.originTerm(node)) {
            continue;
        }
        let names = new FieldNames();
        let known = new PairIndex();
        let distinct = true;
        for (let slot: uint32 = 0; slot < syntax.childCount(node); slot += 1) {
            const name = syntax.child(syntax.child(node, slot), 0);
            if (known.insert(nameId(syntax, name).position, 0, slot) !== null) {
                distinct = false;
            }
            const annotation = syntax.child(syntax.child(node, slot), 1);
            names.field(spelling(syntax, name), new PassingMode(fieldMode(bindings, annotation)));
        }
        if (distinct && !types.declareRecord(node, names, reports, syntax.span(node))) {
            return false;
        }
    }
    return true;
}

// The record index is ready. Loanless parameters are now known too.
export function declareLayouts(bindings: Bindings, types: mut<Types>, reports: mut<Reports>): boolean {
    let layouts: mut<OriginLayouts> = types.layouts;
    const syntax = bindings.syntax();
    if (!declareContents(bindings, layouts, reports)) {
        return false;
    }
    for (let end = bindings.count(); end > 0; end -= 1) {
        const owner = bindings.declarationAt(end - 1);
        const definition = bindings.definition(owner);
        if (is<Field>(syntax.production(definition))) {
            const parent = bindings.parent(owner);
            if (parent !== null) {
                layouts.field(owner, parent);
            }
        }
        const aggregate = syntax.production(definition);
        if (!is<Aggregate>(aggregate) || !classRole(aggregate.role) || layouts.empty(owner)) {
            continue;
        }
        const paths = collectPaths(new PathRequest(bindings, definition, owner, true, layouts), reports);
        if (paths === null) {
            return false;
        }
        layouts.record(owner, move(paths));
    }
    return true;
}
