import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issuePATTERN02, issuePATTERN03 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { partNames } from "../../names/declarations/destructuring.js";
import { LocalValue } from "../../names/declarations/symbol.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { localLet } from "../../syntax/tokens/operation-roles.js";
import { GapPart, Part, PartName, Parts, RestPart } from "../../syntax/nodes/parts.js";
import type { Local as Written } from "../../syntax/nodes/statement.js";
import { kindRecord, kindNever } from "../../types/domains/domains.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, PassingMode, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { noteFunction, settled } from "../closures/callables.js";
import { coalesce, Coalesce, Fallback } from "../choices/coalesce.js";
import type { Context } from "../context/context.js";
import { closeScope, fail } from "../branches/exits.js";
import { type ExpressionId, Faulty, Read, Tested, Transfer, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { NewName, present } from "../collections/introductions.js";
import { Local, type LocalId } from "../rows/locals.js";
import { SelectField } from "../collections/members.js";
import { Request } from "../choices/operands.js";
import { Elements, PlacePart } from "./elements.js";
import {
    accessibleField,
    divisible,
    fieldCount,
    fieldPlace,
    fieldType,
    lends,
    publicName,
    refuseParts,
    separable,
    stands,
} from "../places/pattern-sources.js";
import { Gathering } from "./records.js";
import {
    constantNames,
    Facing,
    itemAt,
    moduleNames,
    partsAt,
    Steps,
    type Taker,
    taken,
    variableNames,
} from "./steps.js";
import { refine } from "../places/places.js";
import { checkExpression } from "../expressions/spine.js";
import { halvesOf, Halving, splits } from "./splits.js";
import { Expecting, type Sequence, Unpacking } from "../rows/statements.js";
import { resolve } from "../inputs/static.js";
import { Grant } from "../places/transfers.js";

// The locals for the fields of a value that is taken apart, and which of them the pattern has named.
class Fields {
    readonly type: TypeId;
    readonly first: uint32;
    named: Uint32Vector;

    constructor(type: TypeId, first: uint32, named: owned<Uint32Vector>) {
        this.type = type;
        this.first = first;
        this.named = move(named);
    }

    local(position: uint32): LocalId {
        return new Id<Local>(this.first + position);
    }
}

// A local without a name whose value a pattern takes apart, and the node that its messages are related to.
export class Whole implements ImplicitlyCopyable {
    readonly local: LocalId;
    readonly node: NodeId;

    constructor(local: LocalId, node: NodeId) {
        this.local = local;
        this.node = node;
    }
}

// A pattern and the expression on its right side. The type is that of the value, if it is written.
export class Given implements ImplicitlyCopyable {
    readonly pattern: NodeId;
    readonly source: NodeId;
    readonly annotation: NodeId | null;
    readonly required: TypeId | null;

    constructor(pattern: NodeId, source: NodeId, annotation: NodeId | null, required: TypeId | null) {
        this.pattern = pattern;
        this.source = source;
        this.annotation = annotation;
        this.required = required;
    }
}

// One pattern. Its parts go to new names or to places.
export class Naming {
    steps: Steps;
    // The parts for places that exist, in their order.
    destinations: List<Facing>;

    constructor(rows: TypedRows, taker: Taker) {
        this.steps = new Steps(rows, taker);
        this.destinations = createList<Facing>();
    }

    // A pattern opposite an expression of the source.
    declared(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        reports: mut<Reports>,
    ): void {
        const free = given.annotation === null || given.required === null;
        if (free && this.steps.opposite(context, rows, given.pattern, given.source, reports)) {
            this.face(context, rows, reports);
            return;
        }
        const id = checkExpression(context, rows, new Request(given.source, given.required, false), reports);
        if (id === null) {
            this.steps.sound = false;
        } else {
            this.apart(context, rows, given, id, reports);
        }
    }

    // A written type is that of the value, not of the names.
    apart(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const annotation = given.annotation;
        const required = given.required;
        if (!present(context, rows, id, given.pattern, reports)) {
            this.steps.sound = false;
        } else if (annotation !== null && new PassingMode(context.headers.loanAccess(annotation)).mutable()) {
            this.steps.refuse(context, issuePATTERN03, annotation, reports);
        } else if (
            annotation !== null &&
            required !== null &&
            !Destination.value(required, annotation).fits(context, rows, given.source, rows.expressions.at(id), reports)
        ) {
            this.steps.sound = false;
        } else {
            this.divide(context, rows, given.pattern, id, reports);
        }
    }

    // `split` of an array, a list or a slice gives two loans at once, and no value. That of a text gives a list.
    halved(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        call: NodeId,
        reports: mut<Reports>,
    ): void {
        const outer = context.halves;
        context.halves = call;
        const id = checkExpression(context, rows, new Request(given.source, given.required, false), reports);
        context.halves = outer;
        if (id === null) {
            this.steps.sound = false;
        } else if (splits(rows, id)) {
            const halving = new Halving(given.pattern, given.annotation, this.steps.taker.mutable);
            halving.bind(context, rows, this.steps, id, reports);
        } else {
            this.apart(context, rows, given, id, reports);
        }
    }

    // The names get the values that were kept, from left to right.
    private face(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        for (let position: uint32 = 0; position < rowCount(this.steps.facings) && !reports.stopped(); position += 1) {
            const facing: Facing = rowAt(this.steps.facings, position);
            if (is<Parts>(context.bindings.syntax().production(facing.target))) {
                this.divide(context, rows, facing.target, facing.value, reports);
            } else if (this.steps.taker.writes) {
                appendRow(this.destinations, facing);
            } else {
                this.name(context, rows, facing.target, facing.value, reports);
            }
        }
    }

    // The value of the expression has the parts.
    divide(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const row: TypedExpression = rows.expressions.at(id);
        const syntax = context.bindings.syntax();
        const data = partsAt(context, pattern);
        if (!reports.admitWork(chargeCandidate, data.items.count, syntax.span(pattern))) {
            return;
        }
        if (is<Faulty>(row.meaning)) {
            this.steps.sound = false;
        } else if (!divisible(context, row.type, data.named)) {
            this.steps.sound = false;
            refuseParts(context, pattern, data.named, row, reports);
        } else if (!lends(context, rows, id)) {
            const grant = Grant.binding(ownedPassing, row.type);
            if (
                !separable(context, row.type, pattern, reports) ||
                !grant.accepts(context, rows, id, reports) ||
                !settled(context, rows, id, reports)
            ) {
                this.steps.sound = false;
            } else if (data.named) {
                this.unpack(context, rows, pattern, id, reports);
            } else {
                this.unpackList(context, rows, pattern, id, reports);
            }
        } else {
            const base = stands(rows, id) ? id : this.steps.hold(context, rows, id, reports);
            if (base === null) {
                this.steps.sound = false;
            } else {
                this.lent(context, rows, pattern, base, reports);
            }
        }
    }

    // Each part is a loan of its own or a copy.
    private lent(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        base: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const data = partsAt(context, pattern);
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<GapPart>(item)) {
                const reached = new PlacePart(node, position).reach(context, rows, base, reports);
                if (is<Expecting>(reached)) {
                    this.steps.add(context, rows, node, reached, reports);
                } else if (!reached) {
                    this.steps.sound = false;
                }
            } else if (!is<Part>(item)) {
                this.steps.refuse(context, issuePATTERN03, node, reports);
            } else if (item.field !== null) {
                const name = item.field.of(node);
                const type = rows.expressions.at(base).type;
                const field = accessibleField(context, type, name, reports)
                    ? new SelectField(name, name, false).select(context, rows, base, reports)
                    : null;
                if (field === null) {
                    this.steps.sound = false;
                } else {
                    const refined = refine(context, rows, field, reports);
                    const read = noteFunction(context, rows, refined);
                    this.field(context, rows, node, read, reports);
                }
            } else {
                const element = new PlacePart(node, position).select(context, rows, base, reports);
                if (element === null) {
                    this.steps.sound = false;
                } else if (is<Coalesce>(element)) {
                    this.chosen(context, rows, node, element, reports);
                } else {
                    this.target(context, rows, node, element, reports);
                }
            }
        }
    }

    // The default of a field stands for `null`, as in `??`.
    private field(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const item = context.bindings.syntax().production(node);
        const other = is<Part>(item) ? item.other : null;
        if (other === null) {
            this.target(context, rows, node, id, reports);
            return;
        }
        const written = other.of(node);
        const choice = coalesce(context, rows, id, new Request(written, null, false), reports);
        const test = choice === null ? null : rows.expressions.at(choice.test).meaning;
        if (choice === null) {
            this.steps.sound = false;
        } else if (is<Tested>(test) && test.known !== null && test.known) {
            this.steps.refuse(context, issuePATTERN02, written, reports);
        } else {
            const type = rows.expressions.at(choice.present).type;
            const expected = context.headers.types().kind(type).same(kindNever) ? null : type;
            const fallback = new Request(written, expected, false);
            this.chosen(context, rows, node, new Coalesce(choice.test, choice.present, fallback), reports);
        }
    }

    // The part or its default.
    private chosen(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        choice: Coalesce,
        reports: mut<Reports>,
    ): void {
        const whole = new Request(node, null, false);
        const id = checkExpression(context, rows, new Fallback(choice, whole), reports);
        if (id === null) {
            this.steps.sound = false;
        } else {
            this.target(context, rows, node, id, reports);
        }
    }

    private target(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const item = context.bindings.syntax().production(node);
        if (!is<Part | RestPart>(item)) {
            throw new Error("Expected a part of a pattern");
        }
        const target = is<Part>(item) ? item.target.of(node) : item.target.of(node);
        if (is<Parts>(syntax.production(target))) {
            this.divide(context, rows, target, id, reports);
        } else if (this.steps.taker.writes) {
            this.place(context, rows, target, id, reports);
        } else {
            this.name(context, rows, target, id, reports);
        }
    }

    // A place is written after all parts were taken. A part that has its own local already stays there until then.
    private place(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        if (!present(context, rows, id, target, reports)) {
            this.steps.sound = false;
            return;
        }
        const form = rows.expressions.at(id).meaning;
        const source = is<Transfer>(form) ? rows.expressions.at(form.operand).meaning : null;
        const waits = is<Read>(source) && rows.locals.at(source.local).name === null;
        const kept = waits ? id : this.steps.store(context, rows, id, false, reports);
        if (kept === null) {
            this.steps.sound = false;
        } else {
            appendRow(this.destinations, new Facing(target, kept));
        }
    }

    // A new value belongs to its name. A part of a place is copied if that is implicit, or lent.
    private name(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const syntax = context.bindings.syntax();
        const data = syntax.production(node);
        if (!is<PartName>(data)) {
            throw new Error("Expected a name");
        }
        const name = data.name.of(node);
        if (!present(context, rows, id, name, reports)) {
            this.steps.sound = false;
            return;
        }
        const row: TypedExpression = rows.expressions.at(id);
        const shared =
            !this.steps.taker.owning &&
            lends(context, rows, id) &&
            !supportsCopy(
                context.headers.types(),
                context.flow.observed(context.headers.types(), rows, id, context.scope),
                implicitCopy,
                reports,
                syntax.span(name),
            );
        if (reports.stopped()) {
            return;
        }
        const mode: PassingMode = shared ? readPassing : ownedPassing;
        const declaration = new NewName(node, name, row.type, mode, this.steps.taker.mutable).bind(
            context,
            rows,
            id,
            reports,
        );
        if (declaration === null) {
            this.steps.sound = false;
        } else {
            this.steps.add(context, rows, node, declaration, reports);
        }
    }

    private unpack(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const data = partsAt(context, pattern);
        const value: TypedExpression = rows.expressions.at(id);
        const count = fieldCount(context, value.type);
        let named = new Uint32Vector(count);
        const first = rows.locals.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = fieldType(context, value.type, position, value.node, reports);
            if (type === null) {
                this.steps.sound = false;
                return;
            }
            const types = context.headers.types();
            const access = types.kind(value.type).same(kindRecord)
                ? types.fieldAccess(value.type, position)
                : ownedPassing;
            rows.locals.hide(new Local(value.node, null, type, access, false));
            named.append(0);
        }
        this.steps.add(context, rows, pattern, new Unpacking(id, first, count), reports);
        let fields = new Fields(value.type, first, move(named));
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<RestPart>(item)) {
                this.others(context, rows, node, fields, reports);
            }
            if (!is<Part>(item) || item.field === null) {
                continue;
            }
            const name = item.field.of(node);
            const place = fieldPlace(context, value.type, name, reports);
            if (place === null) {
                this.steps.sound = false;
                continue;
            }
            fields.named.replace(place, 1);
            const part = taken(rows, name, fields.local(place));
            this.field(context, rows, node, part, reports);
        }
    }

    // A record of the public fields that have no name.
    private others(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        fields: Fields,
        reports: mut<Reports>,
    ): void {
        let left = new Gathering();
        for (let position: uint32 = 0; position < fields.named.count(); position += 1) {
            const name = fields.named.at(position) === 0 ? publicName(context, fields.type, position) : null;
            if (name === null) {
                continue;
            }
            left.add(rows, name, node, fields.local(position));
        }
        if (left.count() === 0) {
            this.steps.refuse(context, issuePATTERN02, node, reports);
            return;
        }
        const id = left.record(context, rows, node, reports);
        if (id !== null) {
            this.target(context, rows, node, id, reports);
        }
    }

    private unpackList(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): void {
        const data = partsAt(context, pattern);
        const elements = Elements.open(context, rows, pattern, id, reports);
        if (elements === null) {
            this.steps.sound = false;
            return;
        }
        this.steps.add(context, rows, pattern, elements.action, reports);
        let named: uint32 = 0;
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<RestPart>(item)) {
                const rest = taken(rows, node, elements.rest());
                this.target(context, rows, node, rest, reports);
            }
            const open =
                is<GapPart>(item) || (is<Part>(item) && item.other === null)
                    ? elements.expected(rows, position, is<GapPart>(item))
                    : null;
            if (open !== null) {
                this.steps.add(context, rows, node, open, reports);
                const site = context.bindings.syntax().span(node);
                if (elements.action.counted) {
                    fail(context, site, reports);
                }
            }
            if (!is<Part>(item)) {
                continue;
            }
            const other = item.other;
            const slot = elements.named(named);
            named += 1;
            if (other === null) {
                const element = elements.element(context, rows, node, slot);
                this.target(context, rows, node, element, reports);
            } else if (!elements.action.counted) {
                this.steps.refuse(context, issuePATTERN02, other.of(node), reports);
            } else {
                const choice = elements.choice(context, rows, node, slot, position);
                this.chosen(context, rows, node, choice, reports);
            }
        }
    }

    // The statements of the pattern. Without them each name that has no value is refused, so that its uses have no finding.
    close(
        this: mut<Naming>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        reports: Reports,
    ): Sequence | null {
        if (this.steps.sound && !reports.stopped()) {
            return rows.pattern(this.steps.statements);
        }
        let names = new IdList<Node>();
        partNames(context.bindings.syntax(), pattern, names);
        for (let position: uint32 = 0; position < names.count(); position += 1) {
            const name = names.at(position);
            if (rows.locals.settled(name)) {
                continue;
            }
            rows.locals.refuse(name);
            if (!this.steps.taker.mutable) {
                context.flow.refused.insert(name.position, 0, 0);
            }
        }
        return null;
    }
}

// The statements that take a value apart, and the record of what they give.
export class Divided implements ImplicitlyCopyable {
    readonly group: Sequence;
    readonly value: ExpressionId;

    constructor(group: Sequence, value: ExpressionId) {
        this.group = group;
        this.value = value;
    }
}

// The value of an input or of an item, which the pattern takes apart at the beginning of the body. `node` is where it comes from.
export function parted(
    context: mut<Context>,
    rows: mut<TypedRows>,
    pattern: NodeId,
    whole: Whole,
    reports: mut<Reports>,
): Sequence | null {
    const site = context.bindings.syntax().span(pattern);
    const local = whole.local;
    let naming = new Naming(rows, constantNames);
    context.exits.openScope();
    const row: Local = rows.locals.at(local);
    const id = row.content.owned()
        ? taken(rows, whole.node, local)
        : rows.expression(whole.node, row.type, new Read(local));
    naming.divide(context, rows, pattern, id, reports);
    const group = naming.close(context, rows, pattern, reports);
    closeScope(context, site, reports);
    return group;
}

// `const { a, b } = value`.
export function named(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Written,
    reports: mut<Reports>,
): Sequence | null {
    const site = context.bindings.syntax().span(node);
    const pattern = data.name.of(node);
    const annotation = data.annotation === null ? null : data.annotation.of(node);
    let naming = new Naming(rows, data.role.same(localLet) ? variableNames : constantNames);
    context.exits.openScope();
    if (annotation !== null && !resolve(context, annotation, reports)) {
        naming.steps.sound = false;
    } else {
        const required = annotation === null ? null : context.headers.typeAt(annotation);
        const given = new Given(pattern, data.value.of(node), annotation, required);
        const call = halvesOf(context, pattern, given.source);
        if (call === null) {
            naming.declared(context, rows, given, reports);
        } else {
            naming.halved(context, rows, given, call, reports);
        }
    }
    const group = naming.close(context, rows, pattern, reports);
    closeScope(context, site, reports);
    return group;
}

// `const { a, b } = value` of a module. The value of the body is a record of all new names, each with a value of its own.
// Nothing could use a pattern without a name.
export function record(
    context: mut<Context>,
    rows: mut<TypedRows>,
    given: Given,
    reports: mut<Reports>,
): Divided | null {
    const site = context.bindings.syntax().span(given.pattern);
    let names = new IdList<Node>();
    partNames(context.bindings.syntax(), given.pattern, names);
    if (names.count() === 0) {
        reports.report(Finding.plain(issuePATTERN02, site, null));
        return null;
    }
    let naming = new Naming(rows, moduleNames);
    context.exits.openScope();
    naming.declared(context, rows, given, reports);
    const group = naming.close(context, rows, given.pattern, reports);
    closeScope(context, site, reports);
    if (group === null) {
        return null;
    }
    let all = new Gathering();
    for (let position: uint32 = 0; position < names.count(); position += 1) {
        const syntax = context.bindings.syntax();
        const node = names.at(position);
        const data = syntax.production(node);
        const local = rows.locals.resolve(new LocalValue(node));
        if (!is<PartName>(data) || local === null) {
            throw new Error("Expected a name with a value");
        }
        all.add(rows, spelling(syntax, data.name.of(node)), node, local);
    }
    const value = all.record(context, rows, given.pattern, reports);
    return value === null ? null : new Divided(group, value);
}
