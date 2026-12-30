import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueARROW01, issueARROW02 } from "../../diagnostics/codes.js";
import { chargeAccess, chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { RegionId, Regions } from "../../flow/regions.js";
import { LocalValue } from "../../names/declarations/symbol.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { Error, type borrow, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import { Literal } from "../../syntax/tokens/leaves.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Id } from "../../base/identity/id.js";
import { outcome } from "../../signatures/types/results.js";
import {
    mutablePassing,
    ownedPassing,
    type ParameterList,
    PassingMode,
    readPassing,
    type TypeId,
    type TypeRow,
} from "../../types/rows/type-rows.js";
import { kindUnion } from "../../types/domains/domains.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { Scalar } from "../../types/domains/value.js";
import {
    BodyCheck,
    hasLonger,
    leftOut,
    longerArm,
    parameterCount,
    resolveWritten,
    ResultMissing,
    type Signature,
    signature,
} from "./arrows.js";
import { Attempt } from "../context/attempt.js";
import { emptied, startReader } from "./callables.js";
import { BodyResult, type TypedBody, type TypedRows } from "../rows/body.js";
import { type Bodies, Context, type Expectation, Unit } from "../context/context.js";
import { openArrow, outerPath } from "./enclosing.js";
import {
    CapturedPlace,
    Element,
    type ExpressionId,
    Projection,
    Read,
    Transfer,
    type TypedExpression,
    View,
} from "../rows/expressions.js";
import { FieldAt } from "../rows/field-rows.js";
import { faulty } from "../places/findings.js";
import type { Local } from "../rows/locals.js";
import { rights } from "../places/places.js";
import { Range } from "../context/requests.js";
import type { Returned } from "../rows/returned.js";
import { BodyFit, BodyType, contradicted } from "../context/trials.js";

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
    if (access.owned()) {
        return 2;
    }
    return access.mutable() ? 1 : 0;
}

function inside(regions: Regions, outer: RegionId, inner: RegionId): boolean {
    const depth = regions.at(outer).depth;
    let current = inner;
    while (regions.at(current).depth > depth) {
        const parent = regions.at(current).parent;
        if (parent === null) {
            return false;
        }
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
            if (this.taken.lookup(current.position, 0) !== null) {
                access = ownedPassing;
            } else if (rows.writes(current) && !access.owned()) {
                access = mutablePassing;
            }
            const part = rows.expressions.at(current).meaning;
            if (is<View>(part)) {
                current = part.base;
                place = current;
            } else if (is<Element>(part)) {
                current = part.base;
                if (part.known === null || part.bound !== null) {
                    place = current;
                }
            } else if (is<Projection>(part)) {
                current = part.base;
            } else {
                if (!is<Read>(part) || rows.locals.outside(part.local) === null) {
                    return;
                }
                break;
            }
        }
        const region = rows.places.at(place);
        if (region === null) {
            throw new Error("Missing place of a capture");
        }
        this.insert(
            new Use(place, region, access, rows.expressions.at(id).node, rows.expressions.at(current).node.position),
        );
    }

    // Expressions are nearly in source order. Only a number before an operator comes after the other operand.
    private insert(this: mut<Uses>, use: Use): void {
        appendRow(this.found, use);
        let position = rowCount(this.found) - 1;
        while (position > 0) {
            const previous: Use = rowAt(this.found, position - 1);
            if (previous.first <= use.first) {
                return;
            }
            exchangeRow(this.found, position, previous);
            exchangeRow(this.found, position - 1, use);
            position -= 1;
        }
    }

    // The operand of a request runs while the compiler runs, so the closure needs nothing for it.
    collect(this: mut<Uses>, rows: TypedRows): void {
        const running = new Range(rows, 0, rows.expressions.count());
        for (let i: uint32 = 0; i < running.end; i += 1) {
            i = running.next(i);
            const form = rows.expressions.at(rows.expressionAt(i)).meaning;
            if (is<Projection>(form)) {
                this.bases.insert(form.base.position, 0, 0);
            } else if (is<Element>(form)) {
                this.bases.insert(form.base.position, 0, 0);
            } else if (is<View>(form)) {
                this.bases.insert(form.base.position, 0, 0);
            } else if (is<Transfer>(form) && form.moving) {
                this.taken.insert(form.operand.position, 0, 0);
            }
        }
        for (let i: uint32 = 0; i < running.end; i += 1) {
            i = running.next(i);
            if (this.bases.lookup(i, 0) === null) {
                this.use(rows, rows.expressionAt(i));
            }
        }
    }

    // No place in the result contains another one.
    merged(rows: TypedRows, site: NodeId, context: Context, reports: mut<Reports>): List<Use> {
        const regions: borrow<Regions> = rows.places.regions;
        let result = createList<Use>();
        for (let i: uint32 = 0; i < rowCount(this.found); i += 1) {
            let use: Use = rowAt(this.found, i);
            if (!reports.admitWork(chargeAccess, rowCount(result) + 1, context.bindings.syntax().span(site))) {
                break;
            }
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
            if (at === null) {
                appendRow(kept, use);
            }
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
        if (is<Projection>(part)) {
            current = part.base;
        } else if (is<Element>(part)) {
            current = part.base;
        } else {
            break;
        }
    }
    let result = path.pop();
    const root = inner.expressions.at(result);
    const name = root.meaning;
    const outside = is<Read>(name) ? inner.locals.outside(name.local) : null;
    if (outside === null) {
        throw new Error("Expected a name from outside");
    }
    result = outer.expression(root.node, root.type, new Read(outside.source));
    while (path.count() !== 0) {
        const row = inner.expressions.at(path.pop());
        const part = row.meaning;
        if (is<Projection>(part)) {
            const shared = part.shared === null ? null : outer.adopt(inner, part.shared);
            const name = outer.places.field(inner.places.nameOf(part.name));
            const at = new FieldAt(part.field, part.position, name);
            result = outer.expression(row.node, row.type, new Projection(result, at, shared, part.rights));
            continue;
        }
        if (!is<Element>(part)) {
            throw new Error("Expected a step of a capture");
        }
        const index = inner.expressions.at(part.index);
        const value = inner.known.constant(inner.expressions, part.index);
        if (!is<Scalar>(value)) {
            throw new Error("Expected a known index");
        }
        const position = outer.expression(index.node, index.type, value);
        result = outer.expression(
            row.node,
            row.type,
            new Element(result, position, part.known, part.bound, part.rights),
        );
    }
    return result;
}

function declaration(context: Context, rows: TypedRows, place: ExpressionId): NodeId {
    let current = place;
    while (true) {
        const row = rows.expressions.at(current);
        const part = row.meaning;
        if (is<Projection>(part)) {
            current = part.base;
        } else if (is<Element>(part)) {
            current = part.base;
        } else {
            // `this` has no name to look up.
            const self = is<Literal>(context.bindings.syntax().production(row.node));
            const name = self ? null : context.bindings.value(row.node);
            if (is<LocalValue>(name)) {
                return name.site;
            }
            if (!is<Read>(part)) {
                throw new Error("Expected a name from outside");
            }
            const method = context.bindings.definition(context.declaration);
            const data = context.bindings.syntax().production(method);
            // A method without a written receiver has it as a whole.
            return self && is<Routine>(data) && data.parameters.receiver === null
                ? method
                : rows.locals.at(part.local).site;
        }
    }
}

// Whether no loan is on the way to the place.
function owned(rows: TypedRows, place: ExpressionId): boolean {
    let current = place;
    while (true) {
        const part = rows.expressions.at(current).meaning;
        if (is<Read>(part)) {
            return rows.locals.at(part.local).content.owned();
        }
        const step = is<Projection>(part) ? part.rights : is<Element>(part) ? part.rights : null;
        if (step !== null && !step.content.owned()) {
            return false;
        }
        if (is<Projection>(part)) {
            current = part.base;
        } else if (is<Element>(part)) {
            current = part.base;
        } else {
            return true;
        }
    }
}

function found(body: TypedBody): TypeId | null {
    const returned: borrow<Returned | null> = body.returned;
    if (returned === null) {
        throw new Error("Missing result of an open body");
    }
    return returned.ends ? returned.type : null;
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

    private capture(
        context: mut<Context>,
        outer: mut<TypedRows>,
        inner: TypedRows,
        use: Use,
        reports: mut<Reports>,
    ): CapturedPlace | null {
        const syntax = context.bindings.syntax();
        const place = rebuilt(outer, inner, use.place);
        const value: TypedExpression = outer.expressions.at(place);
        const site = syntax.span(this.arrow);
        const copied =
            this.moving &&
            supportsCopy(
                context.headers.types(),
                context.flow.observed(context.headers.types(), outer, place, context.scope),
                implicitCopy,
                reports,
                site,
            );
        // The arrow changes its copy. Through a loan that would look like a change of what was lent.
        const allowed = copied
            ? use.access.read() || owned(outer, place)
            : this.moving
              ? rights(context, outer, value).movable
              : !use.access.owned();
        if (!allowed) {
            const related = syntax.span(declaration(context, outer, place));
            reports.report(Finding.plain(issueARROW02, syntax.span(use.site), related));
            return null;
        }
        if (!this.moving) {
            if (use.access.mutable()) {
                context.flow.exclusive(context.headers.types(), outer, place, site, reports);
            }
            return new CapturedPlace(place, use.access, use.region, use.site);
        }
        if (!copied) {
            emptied(context, outer, place, site, reports);
        }
        const taken = outer.expression(value.node, value.type, new Transfer(place, !copied));
        return new CapturedPlace(taken, ownedPassing, use.region, use.site);
    }

    private body(
        context: mut<Context>,
        rows: TypedRows,
        check: BodyCheck,
        tried: boolean,
        reports: mut<Reports>,
    ): TypedBody | null {
        let readers = new IdList<Local>();
        let inputs = openArrow(context, rows, this.arrow, check.inputs, readers);
        const bodies: borrow<Bodies> = context.bodies;
        const output = check.output;
        const unit = new Unit(context.declaration, this.arrow, is<BodyResult>(output) ? output.type : null);
        let inner = new Context(context.bindings, context.headers, bodies, context.trials, unit);
        inner.tried = tried || context.tried;
        inner.asked = context.asked;
        inner.application = context.application;
        inner.flow.enclose(context.flow);
        for (let i: uint32 = 0; i < readers.count(); i += 1) {
            startReader(inner, inputs, readers.at(i));
        }
        return bodies.arrow(inner, move(inputs), output, reports);
    }

    private admit(context: Context, reports: mut<Reports>): boolean {
        const names = context.bindings.captureCount(this.arrow);
        return reports.admitWork(chargeCandidate, names + 1, context.bindings.syntax().span(this.arrow));
    }

    // What the body gives for these inputs. Null after a finding. The outer body stays as it is.
    private opened(
        context: mut<Context>,
        rows: mut<TypedRows>,
        wanted: BodyCheck,
        reports: mut<Reports>,
    ): BodyType | null {
        const access = wanted.output;
        if (!is<PassingMode>(access)) {
            throw new Error("Expected an open body");
        }
        if (!this.admit(context, reports)) {
            return null;
        }
        const names = outerPath(context, rows, this.arrow);
        const count = parameterCount(context, this.arrow);
        const path = names === null ? null : context.trials.opened(names, wanted.inputs, count, access);
        const known = path === null ? null : context.trials.given(path);
        if (known !== null) {
            return known;
        }
        const trial = new Attempt(context, rows, reports);
        const checked = this.body(context, rows, wanted, true, reports);
        const type = checked === null ? null : new BodyType(found(checked), context.trials.needsClaim);
        if (type === null) {
            trial.report(context, rows, reports);
            return null;
        }
        trial.discard(context, rows, reports);
        if (path !== null) {
            context.trials.give(path, type);
        }
        return type;
    }

    // The result of the arrow, or its whole type if `whole`. The type is null if every way throws.
    given(context: mut<Context>, rows: mut<TypedRows>, wanted: BodyCheck, reports: mut<Reports>): BodyType | null {
        const body = this.opened(context, rows, wanted, reports);
        if (body === null) {
            return null;
        }
        const result = body.type;
        if (result === null || reports.stopped()) {
            return body;
        }
        if (!wanted.whole) {
            const syntax = context.bindings.syntax();
            return new BodyType(outcome(syntax, this.arrow, result, context.headers.editTypes()), body.claims);
        }
        const type = this.typed(context, wanted.inputs, result, reports);
        return type === null ? null : new BodyType(type, body.claims);
    }

    private typed(context: mut<Context>, inputs: ParameterList, result: TypeId, reports: mut<Reports>): TypeId | null {
        return context.headers.inferredArrow(context.bindings, this.arrow, inputs, result, reports);
    }

    // Whether the types in the body fit this signature. The outer body stays as it is.
    tried(context: mut<Context>, rows: mut<TypedRows>, type: TypeId, reports: mut<Reports>): BodyFit {
        if (!this.admit(context, reports)) {
            return new BodyFit(false, false);
        }
        const check = BodyCheck.signature(context, this.arrow, type);
        const output = check.output;
        if (!is<BodyResult>(output)) {
            throw new Error("Expected the result of a signature");
        }
        // Two signatures that differ only in what the arrow leaves out have one answer.
        const names = outerPath(context, rows, this.arrow);
        const count = parameterCount(context, this.arrow);
        const path = names === null ? null : context.trials.opened(names, check.inputs, count, output.access);
        const known = path === null ? null : context.trials.answer(path, output.type);
        if (known !== null) {
            return known;
        }
        const trial = new Attempt(context, rows, reports);
        const first = reports.findingCount();
        const body = this.body(context, rows, check, true, reports);
        const answer = new BodyFit(body !== null || !contradicted(first, reports), context.trials.needsClaim);
        trial.discard(context, rows, reports);
        if (reports.stopped()) {
            return new BodyFit(false, false);
        }
        if (path !== null) {
            context.trials.record(path, output.type, answer);
        }
        return answer;
    }

    // An arm of a union with the inputs of the arrow does not hide one with more, if the body does not fit it.
    signature(context: mut<Context>, rows: mut<TypedRows>, expected: Expectation, reports: mut<Reports>): Signature {
        const first = signature(context, this.arrow, expected, reports);
        if (!is<Id<TypeRow>>(first) || expected === null || !context.headers.types().kind(expected).same(kindUnion)) {
            return first;
        }
        const rest = leftOut(context, this.arrow, first);
        if (rest === null || rest !== 0 || !hasLonger(context, this.arrow, expected)) {
            return first;
        }
        if (this.tried(context, rows, first, reports).fits || reports.stopped()) {
            return first;
        }
        return longerArm(context, this.arrow, expected, first, reports);
    }

    // Null after a finding.
    expect(
        context: mut<Context>,
        rows: mut<TypedRows>,
        expected: Expectation,
        reports: mut<Reports>,
    ): TypeId | ResultMissing | null {
        if (!resolveWritten(context, this.arrow, reports)) {
            return null;
        }
        const own = this.signature(context, rows, expected, reports);
        if (!is<Id<Node>>(own)) {
            return own;
        }
        reports.report(Finding.plain(issueARROW01, context.bindings.syntax().span(own), null));
        return null;
    }

    // The outer body stays as it is. Null after a finding.
    checked(
        context: mut<Context>,
        rows: TypedRows,
        own: TypeId | ResultMissing,
        reports: mut<Reports>,
    ): TypedBody | null {
        const check = is<Id<TypeRow>>(own)
            ? BodyCheck.signature(context, this.arrow, own)
            : BodyCheck.written(context, this.arrow);
        return this.body(context, rows, check, false, reports);
    }

    typeOf(context: mut<Context>, own: TypeId | ResultMissing, body: TypedBody, reports: mut<Reports>): TypeId | null {
        if (is<Id<TypeRow>>(own)) {
            return own;
        }
        const check = BodyCheck.written(context, this.arrow);
        return this.typed(context, check.inputs, body.result.type, reports);
    }

    // Checks the body, then uses each captured place once in the outer body.
    check(context: mut<Context>, rows: mut<TypedRows>, expected: Expectation, reports: mut<Reports>): ExpressionId {
        const own = this.expect(context, rows, expected, reports);
        const body = own === null ? null : this.checked(context, rows, own, reports);
        const actual = own === null || body === null ? null : this.typeOf(context, own, body, reports);
        if (body === null || actual === null) {
            return faulty(context, rows, this.node);
        }
        const type = expected !== null && context.headers.types().baseType(expected).same(actual) ? expected : actual;
        const once = context.headers.types().callableOnce(type);
        const source = once && !this.moving ? new ArrowSite(this.arrow, this.node, true) : this;
        let uses = new Uses();
        uses.collect(body.rows);
        const places = uses.merged(body.rows, this.arrow, context, reports);
        let captures = createList<CapturedPlace>();
        let changing = false;
        for (let i: uint32 = 0; i < rowCount(places); i += 1) {
            const use = rowAt(places, i);
            if (rank(use.access) !== 0) {
                changing = true;
            }
            const capture = source.capture(context, rows, body.rows, use, reports);
            if (capture !== null) {
                appendRow(captures, capture);
            }
        }
        if (rowCount(captures) !== rowCount(places) || reports.stopped()) {
            return faulty(context, rows, this.node);
        }
        const value = rows.arrow(move(body), captures, this.arrow, source.moving);
        const id = rows.expression(this.node, type, value);
        if (changing && !once) {
            rows.change(id);
        }
        return id;
    }
}
