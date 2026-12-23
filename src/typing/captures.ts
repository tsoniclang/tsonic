import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueARROW01, issueARROW02 } from "../diagnostics/codes.js";
import { chargeAccess, chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { RegionId, Regions } from "../flow/regions.js";
import { LocalValue, ParameterValue } from "../names/symbol.js";
import { Routine } from "../syntax/declaration.js";
import { Error, type borrow, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import { Literal } from "../syntax/leaves.js";
import type { Node, NodeId } from "../syntax/node.js";
import type { Id } from "../base/id.js";
import { kindNominal, kindUnion } from "../types/domains.js";
import { mutablePassing, ownedPassing, PassingMode, readPassing, type TypeId } from "../types/type-rows.js";
import { Scalar } from "../types/value.js";
import { signature } from "./arrows.js";
import { Attempt } from "./attempt.js";
import { emptied, startReader } from "./callables.js";
import { BodyResult, type TypedBody, type TypedRows } from "./body.js";
import { type Bodies, Context, type Expectation, Unit } from "./context.js";
import { openArrow } from "./enclosing.js";
import { ArrowValue, CapturedPlace, Element, type ExpressionId, Payload, Projection, Read, Transfer,
    type TypedExpression, View } from "./expressions.js";
import type { Local } from "./locals.js";
import { faulty } from "./operands.js";
import { rights } from "./places.js";
import { contradicted, outerTypes } from "./trials.js";

// A place outside that the body uses. `site` is the first use that needs this access.
class Use implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly region: RegionId;
    readonly access: PassingMode;
    readonly site: NodeId;
    readonly first: uint32;

    constructor(place: ExpressionId, region: RegionId, access: PassingMode, site: NodeId, first: uint32) {
        this.place = place;
        this.region = region;
        this.access = access;
        this.site = site;
        this.first = first;
    }

    // The place of `other` covers both if `wider`.
    join(other: Use, wider: boolean): Use {
        const place = wider ? other : this;
        const same = rank(other.access) === rank(this.access);
        const earlier = other.site.position < this.site.position;
        const stronger = rank(other.access) > rank(this.access) || (same && earlier) ? other : this;
        return new Use(place.place, place.region, stronger.access, stronger.site, this.first);
    }
}

function rank(access: PassingMode): uint32 {
    if (access.owned()) return 2;
    return access.mutable() ? 1 : 0;
}

function inside(regions: Regions, outer: RegionId, inner: RegionId): boolean {
    const depth = regions.at(outer).depth;
    let current = inner;
    while (regions.at(current).depth > depth) {
        const parent = regions.at(current).parent;
        if (parent === null) return false;
        current = parent;
    }
    return current.same(outer);
}

class Uses {
    private bases: PairIndex;
    private taken: PairIndex;
    found: List<Use>;

    constructor() {
        this.bases = new PairIndex();
        this.taken = new PairIndex();
        this.found = createList<Use>();
    }

    // The path ends before an index that is not known, an arm of a union and the payload of a resource.
    private use(this: mut<Uses>, rows: TypedRows, id: ExpressionId): void {
        let place = id;
        let current = id;
        let access = readPassing;
        while (true) {
            if (this.taken.lookup(current.position, 0) !== null) access = ownedPassing;
            else if (rows.writes(current) && !access.owned()) access = mutablePassing;
            const part = rows.expressions.at(current).meaning;
            if (is<View>(part)) {
                current = part.base;
                place = current;
            } else if (is<Element>(part)) {
                current = part.base;
                if (part.known === null || part.bound !== null) place = current;
            } else if (is<Payload>(part)) {
                current = part.base;
                place = current;
            } else if (is<Projection>(part)) current = part.base;
            else {
                if (!is<Read>(part) || rows.locals.outside(part.local) === null) return;
                break;
            }
        }
        const region = rows.places.at(place);
        if (region === null) throw new Error("Missing place of a capture");
        this.insert(new Use(place, region, access, rows.expressions.at(id).node, rows.expressions.at(current).node.position));
    }

    // Expressions are nearly in source order. Only a number before an operator comes after the other operand.
    private insert(this: mut<Uses>, use: Use): void {
        appendRow(this.found, use);
        let position = rowCount(this.found) - 1;
        while (position > 0) {
            const previous: Use = rowAt(this.found, position - 1);
            if (previous.first <= use.first) return;
            exchangeRow(this.found, position, previous);
            exchangeRow(this.found, position - 1, use);
            position -= 1;
        }
    }

    collect(this: mut<Uses>, rows: TypedRows): void {
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const form = rows.expressions.at(rows.expressionAt(i)).meaning;
            if (is<Projection>(form)) this.bases.insert(form.base.position, 0, 0);
            else if (is<Element>(form)) this.bases.insert(form.base.position, 0, 0);
            else if (is<View>(form)) this.bases.insert(form.base.position, 0, 0);
            else if (is<Payload>(form)) this.bases.insert(form.base.position, 0, 0);
            else if (is<Transfer>(form) && form.moving) this.taken.insert(form.operand.position, 0, 0);
        }
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            if (this.bases.lookup(i, 0) === null) this.use(rows, rows.expressionAt(i));
        }
    }

    // No place in the result contains another one.
    merged(rows: TypedRows, site: NodeId, context: Context, reports: mut<Reports>): List<Use> {
        const regions: borrow<Regions> = rows.places.regions;
        let result = createList<Use>();
        for (let i: uint32 = 0; i < rowCount(this.found); i += 1) {
            let use: Use = rowAt(this.found, i);
            if (!reports.admitWork(chargeAccess, rowCount(result) + 1, context.bindings.syntax().span(site))) break;
            let kept = createList<Use>();
            let at: uint32 | null = null;
            for (let j: uint32 = 0; j < rowCount(result); j += 1) {
                const prior: Use = rowAt(result, j);
                const covered = inside(regions, prior.region, use.region);
                if (!covered && !inside(regions, use.region, prior.region)) {
                    appendRow(kept, prior);
                    continue;
                }
                // Several places below the new one become one capture at the position of the first.
                if (at === null) {
                    use = prior.join(use, !covered);
                    at = rowCount(kept);
                    appendRow(kept, use);
                } else {
                    use = use.join(prior, false);
                    exchangeRow(kept, at, use);
                }
            }
            if (at === null) appendRow(kept, use);
            result = move(kept);
        }
        return move(result);
    }
}

// The same place as an expression of the outer body.
function rebuilt(outer: mut<TypedRows>, inner: TypedRows, place: ExpressionId): ExpressionId {
    let path = new IdList<TypedExpression>();
    let current = place;
    while (true) {
        path.append(current);
        const part = inner.expressions.at(current).meaning;
        if (is<Projection>(part)) current = part.base;
        else if (is<Element>(part)) current = part.base;
        else break;
    }
    let result = path.pop();
    const root = inner.expressions.at(result);
    const name = root.meaning;
    const outside = is<Read>(name) ? inner.locals.outside(name.local) : null;
    if (outside === null) throw new Error("Expected a name from outside");
    result = outer.expression(root.node, root.type, new Read(outside.source));
    while (path.count() !== 0) {
        const row = inner.expressions.at(path.pop());
        const part = row.meaning;
        if (is<Projection>(part)) {
            result = outer.expression(row.node, row.type, new Projection(result, part.field, part.position, part.rights));
            continue;
        }
        if (!is<Element>(part)) throw new Error("Expected a step of a capture");
        const index = inner.expressions.at(part.index);
        const value = inner.known.constant(inner.expressions, part.index);
        if (!is<Scalar>(value)) throw new Error("Expected a known index");
        const position = outer.expression(index.node, index.type, value);
        result = outer.expression(row.node, row.type, new Element(result, position, part.known, part.bound, part.rights));
    }
    return result;
}

function declaration(context: Context, rows: TypedRows, place: ExpressionId): NodeId {
    let current = place;
    while (true) {
        const row = rows.expressions.at(current);
        const part = row.meaning;
        if (is<Projection>(part)) current = part.base;
        else if (is<Element>(part)) current = part.base;
        else {
            // `this` has no name to look up.
            const self = is<Literal>(context.bindings.syntax().production(row.node));
            const name = self ? null : context.bindings.value(row.node);
            if (is<LocalValue>(name)) return name.site;
            if (!is<Read>(part)) throw new Error("Expected a name from outside");
            const method = context.bindings.definition(context.declaration);
            const data = context.bindings.syntax().production(method);
            // A method without a written receiver has it as a whole.
            return self && is<Routine>(data) && data.parameters.receiver === null ? method : rows.locals.at(part.local).site;
        }
    }
}

// Nobody can finish a value inside a closure.
function mustFinish(context: Context, type: TypeId): boolean {
    const types = context.headers.types();
    const kind = types.kind(type);
    if (kind.same(kindNominal)) return context.headers.requiresFinish(types.nominalOwner(type));
    if (!kind.same(kindUnion)) return false;
    for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
        const option = types.alternative(type, arm);
        if (types.kind(option).same(kindNominal) && context.headers.requiresFinish(types.nominalOwner(option))) return true;
    }
    return false;
}

export class ArrowSite implements ImplicitlyCopyable {
    // The arrow, and the expression `move(…)` around it or the arrow again.
    readonly arrow: NodeId;
    readonly node: NodeId;
    readonly moving: boolean;

    constructor(arrow: NodeId, node: NodeId, moving: boolean) {
        this.arrow = arrow;
        this.node = node;
        this.moving = moving;
    }

    private capture(context: mut<Context>, outer: mut<TypedRows>, inner: TypedRows, use: Use,
        reports: mut<Reports>): CapturedPlace | null {
        const syntax = context.bindings.syntax();
        const place = rebuilt(outer, inner, use.place);
        const value: TypedExpression = outer.expressions.at(place);
        const allowed = this.moving ? rights(context, outer, value).movable && !mustFinish(context, value.type) : !use.access.owned();
        if (!allowed) {
            const related = syntax.span(declaration(context, outer, place));
            reports.report(Finding.plain(issueARROW02, syntax.span(use.site), related));
            return null;
        }
        const site = syntax.span(this.arrow);
        if (!this.moving) {
            if (use.access.mutable()) context.flow.exclusive(outer, place, site, reports);
            return new CapturedPlace(place, use.access, use.region);
        }
        emptied(context, outer, place, site, reports);
        const taken = outer.expression(value.node, value.type, new Transfer(place, true));
        return new CapturedPlace(taken, ownedPassing, use.region);
    }

    private body(context: mut<Context>, rows: TypedRows, type: TypeId, tried: boolean, reports: mut<Reports>): TypedBody | null {
        const result = context.headers.types().resultType(type);
        const access = new PassingMode(context.headers.types().resultBinding(type).access);
        let readers = new IdList<Local>();
        let inputs = openArrow(context, rows, this.arrow, type, readers);
        const bodies: borrow<Bodies> = context.bodies;
        const unit = new Unit(context.declaration, this.arrow, result);
        let inner = new Context(context.bindings, context.headers, bodies, context.trials, unit);
        inner.tried = tried || context.tried;
        inner.asked = context.asked;
        for (let i: uint32 = 0; i < readers.count(); i += 1) startReader(inner, inputs, readers.at(i));
        return bodies.arrow(inner, move(inputs), new BodyResult(result, access, false), reports);
    }

    // Whether the types in the body fit this signature. The outer body stays as it is.
    tried(context: mut<Context>, rows: mut<TypedRows>, type: TypeId, reports: mut<Reports>): boolean {
        const names = outerTypes(context.bindings, rows, this.arrow);
        if (names !== null && !reports.admitWork(chargeCandidate, names.count() + 1, context.bindings.syntax().span(this.arrow))) return false;
        const path = names === null ? null : context.trials.path(this.arrow, names);
        const known = path === null ? null : context.trials.answer(path, type);
        if (known !== null) return known;
        const trial = new Attempt(context, rows, reports);
        const first = reports.findingCount();
        const body = this.body(context, rows, type, true, reports);
        const fits = body !== null || !contradicted(first, reports);
        trial.discard(context, rows, reports);
        if (reports.stopped()) return false;
        if (path !== null) context.trials.record(path, type, fits);
        return fits;
    }

    // Checks the body, then uses each captured place once in the outer body.
    check(context: mut<Context>, rows: mut<TypedRows>, expected: Expectation, reports: mut<Reports>): ExpressionId {
        const type = signature(context, this.arrow, expected, reports);
        if (type === null) return faulty(context, rows, this.node);
        if (is<Id<Node>>(type)) {
            reports.report(Finding.plain(issueARROW01, context.bindings.syntax().span(type), null));
            return faulty(context, rows, this.node);
        }
        const body = this.body(context, rows, type, false, reports);
        if (body === null) return faulty(context, rows, this.node);
        let uses = new Uses();
        uses.collect(body.rows);
        const places = uses.merged(body.rows, this.arrow, context, reports);
        let captures = createList<CapturedPlace>();
        let changing = false;
        for (let i: uint32 = 0; i < rowCount(places); i += 1) {
            const use = rowAt(places, i);
            if (rank(use.access) !== 0) changing = true;
            const capture = this.capture(context, rows, body.rows, use, reports);
            if (capture !== null) appendRow(captures, capture);
        }
        if (rowCount(captures) !== rowCount(places) || reports.stopped()) return faulty(context, rows, this.node);
        const value = rows.arrow(move(body), captures, this.arrow, this.moving);
        const id = rows.expression(this.node, type, value);
        if (changing) rows.change(id);
        return id;
    }
}
