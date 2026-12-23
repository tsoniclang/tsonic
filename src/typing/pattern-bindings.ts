import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { issuePATTERN01, issuePATTERN02, issuePATTERN03 } from "../diagnostics/codes.js";
import type { DiagnosticCode } from "../diagnostics/detail.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { partNames } from "../names/destructuring.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList } from "../platform/list.js";
import { ArrayLiteral } from "../syntax/expression.js";
import type { Node, NodeId } from "../syntax/node.js";
import { localLet } from "../syntax/operation-roles.js";
import { GapPart, Part, PartName, Parts, RestPart } from "../syntax/parts.js";
import type { Local as Written } from "../syntax/statement.js";
import { kindNever } from "../types/domains.js";
import { RecordFields } from "../types/records.js";
import { implicitCopy, supportsCopy } from "../types/relations.js";
import { ownedPassing, PassingMode, readPassing, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { noteFunction, settled } from "./callables.js";
import { ungroup } from "./calls.js";
import { coalesce, Coalesce, Fallback } from "./coalesce.js";
import type { Context } from "./context.js";
import { closeScope, fail } from "./exits.js";
import { type ExpressionId, Faulty, Read, RecordPart, Tested, Transfer, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { NewName, present } from "./introductions.js";
import { Local, type LocalId } from "./locals.js";
import { SelectField } from "./members.js";
import { Request } from "./operands.js";
import { Elements, PlacePart } from "./pattern-elements.js";
import { accessibleField, fieldCount, fieldPlace, fieldType, lends, parted, publicName, refuseParts, separable, stands } from "./pattern-sources.js";
import { refine } from "./places.js";
import { holds, leaves } from "./releases.js";
import { checkExpression, checkFallback } from "./spine.js";
import { type Action, Declaration, Evaluation, Expecting, installed, type Sequence, type TypedStatement, Unpacking } from "./statements.js";
import { resolve } from "./static.js";
import { Grant, lasting } from "./transfers.js";

function partsAt(context: Context, pattern: NodeId): Parts {
    const data = context.bindings.syntax().production(pattern);
    if (!is<Parts>(data)) throw new Error("Expected a pattern");
    return data;
}

function itemAt(context: Context, pattern: NodeId, position: uint32): NodeId {
    return context.bindings.syntax().child(pattern, partsAt(context, pattern).items.first + position);
}

// The value of a local without a name goes on to its owner.
function taken(rows: mut<TypedRows>, node: NodeId, local: LocalId): ExpressionId {
    const type = rows.locals.at(local).type;
    const place = rows.expression(node, type, new Read(local));
    return rows.expression(node, type, new Transfer(place, true));
}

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

    local(position: uint32): LocalId { return new Id<Local>(this.first + position); }
}

// One pattern that makes names.
export class Naming {
    private statements: IdList<TypedStatement>;
    private readonly mutable: boolean;
    // The first expression of the next statement.
    private first: uint32;
    private sound: boolean;

    constructor(rows: TypedRows, mutable: boolean) {
        this.statements = new IdList<TypedStatement>();
        this.mutable = mutable;
        this.first = rows.expressions.count();
        this.sound = true;
    }

    private refuse(this: mut<Naming>, context: Context, code: DiagnosticCode, node: NodeId, reports: mut<Reports>): void {
        this.sound = false;
        reports.report(Finding.plain(code, context.bindings.syntax().span(node), null));
    }

    private add(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, action: Action, reports: mut<Reports>): void {
        const id = rows.statement(node, action);
        const root = installed(action);
        const kept = is<Evaluation>(action) ? null : root;
        const site = context.bindings.syntax().span(node);
        if (root !== null && leaves(context, rows, this.first, kept)) {
            rows.leak(id);
            fail(context, site, reports);
        }
        this.first = rows.expressions.count();
        this.statements.append(id);
        if (!holds(context, rows, action)) return;
        rows.hold(id);
        // What a name holds belongs to the block around the pattern.
        if (!is<Declaration>(action) || rows.locals.at(action.local).name === null) context.exits.hold();
    }

    // The value of the expression in a local without a name, so that it is evaluated once.
    private hold(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, id: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const row: TypedExpression = rows.expressions.at(id);
        const grant = Grant.binding(readPassing, row.type);
        if (!grant.accepts(context, rows, row, reports) || !lasting(context, rows, id, reports)) return null;
        const local = rows.locals.hide(new Local(row.node, null, row.type, readPassing, false));
        rows.known.bind(local, id);
        this.add(context, rows, row.node, new Declaration(local, id), reports);
        return rows.expression(row.node, row.type, new Read(local));
    }

    // A written type is that of the value, not of the names.
    declared(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Written, reports: mut<Reports>): void {
        const pattern = data.name.of(node);
        const source = data.value.of(node);
        const annotation = data.annotation === null ? null : data.annotation.of(node);
        if (annotation === null) {
            this.source(context, rows, pattern, source, reports);
            return;
        }
        if (!resolve(context, annotation, reports)) {
            this.sound = false;
            return;
        }
        const required = context.headers.typeAt(annotation);
        if (required === null) throw new Error("Missing type of an annotation");
        if (new PassingMode(context.headers.loanAccess(annotation)).mutable()) {
            this.refuse(context, issuePATTERN03, annotation, reports);
            return;
        }
        const id = checkExpression(context, rows, new Request(source, required, false, false), reports);
        if (id === null || !present(context, rows, id, pattern, reports)) this.sound = false;
        else if (!Destination.value(required, annotation).fits(context, rows, source, rows.expressions.at(id), reports)) this.sound = false;
        else this.divide(context, rows, pattern, id, reports);
    }

    // A pattern opposite an expression of the source.
    private source(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, source: NodeId, reports: mut<Reports>): void {
        if (this.opposite(context, rows, pattern, source, reports)) return;
        const id = checkExpression(context, rows, new Request(source, null, false, false), reports);
        if (id === null || !present(context, rows, id, pattern, reports)) this.sound = false;
        else this.divide(context, rows, pattern, id, reports);
    }

    // `[a, b] = [1, "ok"]`: each element belongs to one position, and there is no array.
    private opposite(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, source: NodeId,
        reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const list = ungroup(syntax, source);
        const literal = syntax.production(list);
        const data = partsAt(context, pattern);
        if (!is<ArrayLiteral>(literal) || data.named) return false;
        for (let position: uint32 = 0; position < data.items.count; position += 1) {
            const item = syntax.production(itemAt(context, pattern, position));
            if (is<RestPart>(item) || (is<Part>(item) && item.other !== null)) return false;
        }
        if (data.items.count !== literal.elements.count) {
            this.sound = false;
            reports.report(Finding.difference(issuePATTERN01, syntax.span(pattern), syntax.span(list), data.items.count, literal.elements.count));
            return true;
        }
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            const value = context.bindings.syntax().child(list, literal.elements.first + position);
            const target = is<Part>(item) ? item.target.of(node) : null;
            this.facing(context, rows, target, value, reports);
        }
        return true;
    }

    // Without a target the value is evaluated and released.
    private facing(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, target: NodeId | null, value: NodeId, reports: mut<Reports>): void {
        if (target !== null && is<Parts>(context.bindings.syntax().production(target))) {
            this.source(context, rows, target, value, reports);
            return;
        }
        const id = checkExpression(context, rows, new Request(value, null, false, false), reports);
        if (id === null || is<Faulty>(rows.expressions.at(id).meaning)) this.sound = false;
        else if (target === null) this.add(context, rows, value, new Evaluation(id), reports);
        else this.name(context, rows, target, id, reports);
    }

    // The value of the expression has the parts.
    divide(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, id: ExpressionId, reports: mut<Reports>): void {
        const row: TypedExpression = rows.expressions.at(id);
        const syntax = context.bindings.syntax();
        const data = partsAt(context, pattern);
        if (!reports.admitWork(chargeCandidate, data.items.count, syntax.span(pattern))) return;
        if (is<Faulty>(row.meaning)) this.sound = false;
        else if (!parted(context, row.type, data.named)) {
            this.sound = false;
            refuseParts(context, pattern, data.named, row, reports);
        } else if (!lends(context, rows, id)) {
            const grant = Grant.binding(ownedPassing, row.type);
            if (!separable(context, row.type, pattern, reports) || !grant.accepts(context, rows, row, reports)
                || !settled(context, rows, id, reports)) this.sound = false;
            else if (data.named) this.unpack(context, rows, pattern, id, reports);
            else this.unpackList(context, rows, pattern, id, reports);
        } else {
            const base = stands(rows, id) ? id : this.hold(context, rows, id, reports);
            if (base === null) this.sound = false;
            else this.lent(context, rows, pattern, base, reports);
        }
    }

    // Each part is a loan of its own or a copy.
    private lent(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, base: ExpressionId, reports: mut<Reports>): void {
        const data = partsAt(context, pattern);
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<GapPart>(item)) continue;
            if (!is<Part>(item)) this.refuse(context, issuePATTERN03, node, reports);
            else if (item.field !== null) {
                const name = item.field.of(node);
                const type = rows.expressions.at(base).type;
                const field = accessibleField(context, type, name, reports)
                    ? new SelectField(name, name).select(context, rows, base, reports) : null;
                if (field === null) this.sound = false;
                else {
                    const refined = refine(context, rows, field, reports);
                    const read = noteFunction(context, rows, refined);
                    this.field(context, rows, node, read, reports);
                }
            } else {
                const element = new PlacePart(node, position).select(context, rows, base, reports);
                if (element === null) this.sound = false;
                else if (is<Coalesce>(element)) this.chosen(context, rows, node, element, reports);
                else this.target(context, rows, node, element, reports);
            }
        }
    }

    // The default of a field stands for `null`, as in `??`.
    private field(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): void {
        const item = context.bindings.syntax().production(node);
        const other = is<Part>(item) ? item.other : null;
        if (other === null) {
            this.target(context, rows, node, id, reports);
            return;
        }
        const written = other.of(node);
        const choice = coalesce(context, rows, id, new Request(written, null, false, false), reports);
        const test = choice === null ? null : rows.expressions.at(choice.test).meaning;
        if (choice === null) this.sound = false;
        else if (is<Tested>(test) && test.known !== null && test.known) this.refuse(context, issuePATTERN02, written, reports);
        else {
            const type = rows.expressions.at(choice.present).type;
            const expected = context.headers.types().kind(type).same(kindNever) ? null : type;
            const fallback = new Request(written, expected, false, false);
            this.chosen(context, rows, node, new Coalesce(choice.test, choice.present, fallback), reports);
        }
    }

    // The part or its default.
    private chosen(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, choice: Coalesce, reports: mut<Reports>): void {
        const whole = new Request(node, null, false, false);
        const id = checkFallback(context, rows, new Fallback(choice, whole), reports);
        if (id === null) this.sound = false;
        else this.target(context, rows, node, id, reports);
    }

    private target(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const item = context.bindings.syntax().production(node);
        if (!is<Part | RestPart>(item)) throw new Error("Expected a part of a pattern");
        const target = is<Part>(item) ? item.target.of(node) : item.target.of(node);
        if (is<Parts>(syntax.production(target))) this.divide(context, rows, target, id, reports);
        else this.name(context, rows, target, id, reports);
    }

    // A new value belongs to its name. A part of a place is copied if that is implicit, or lent.
    private name(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, id: ExpressionId, reports: mut<Reports>): void {
        const syntax = context.bindings.syntax();
        const data = syntax.production(node);
        if (!is<PartName>(data)) throw new Error("Expected a name");
        const name = data.name.of(node);
        if (!present(context, rows, id, name, reports)) {
            this.sound = false;
            return;
        }
        const row: TypedExpression = rows.expressions.at(id);
        const shared = !this.mutable && lends(context, rows, id)
            && !supportsCopy(context.headers.types(), row.type, implicitCopy, reports, syntax.span(name));
        if (reports.stopped()) return;
        const mode: PassingMode = shared ? readPassing : ownedPassing;
        const declaration = new NewName(node, name, row.type, mode, this.mutable).bind(context, rows, id, reports);
        if (declaration === null) this.sound = false;
        else this.add(context, rows, node, declaration, reports);
    }

    private unpack(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, id: ExpressionId, reports: mut<Reports>): void {
        const data = partsAt(context, pattern);
        const value: TypedExpression = rows.expressions.at(id);
        const count = fieldCount(context, value.type);
        let named = new Uint32Vector(count);
        const first = rows.locals.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            const type = fieldType(context, value.type, position, value.node, reports);
            if (type === null) {
                this.sound = false;
                return;
            }
            rows.locals.hide(new Local(value.node, null, type, ownedPassing, false));
            named.append(0);
        }
        this.add(context, rows, pattern, new Unpacking(id, first, count), reports);
        let fields = new Fields(value.type, first, move(named));
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<RestPart>(item)) this.others(context, rows, node, fields, reports);
            if (!is<Part>(item) || item.field === null) continue;
            const name = item.field.of(node);
            const place = fieldPlace(context, value.type, name, reports);
            if (place === null) {
                this.sound = false;
                continue;
            }
            fields.named.replace(place, 1);
            const part = taken(rows, name, fields.local(place));
            this.field(context, rows, node, part, reports);
        }
    }

    // A record of the public fields that have no name.
    private others(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, fields: Fields, reports: mut<Reports>): void {
        let left = new RecordFields();
        let places = new Uint32Vector(fields.named.count());
        for (let position: uint32 = 0; position < fields.named.count(); position += 1) {
            const name = fields.named.at(position) === 0 ? publicName(context, fields.type, position) : null;
            if (name === null) continue;
            left.append(name, rows.locals.at(fields.local(position)).type);
            places.append(position);
        }
        if (left.count() === 0) {
            this.refuse(context, issuePATTERN02, node, reports);
            return;
        }
        const site = context.bindings.syntax().span(node);
        const type = context.headers.editTypes().record(left, reports, site);
        if (type === null) return;
        let parts = createList<RecordPart>();
        for (let position: uint32 = 0; position < places.count(); position += 1) {
            const name = publicName(context, fields.type, places.at(position));
            const slot = name === null ? null : context.headers.types().fieldPosition(type, name);
            if (slot === null) throw new Error("The rest has no such field");
            const value = taken(rows, node, fields.local(places.at(position)));
            appendRow(parts, new RecordPart(value, slot, left.type(position)));
        }
        const literal = rows.record(parts);
        const id = rows.expression(node, type, literal);
        this.target(context, rows, node, id, reports);
    }

    private unpackList(this: mut<Naming>, context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, id: ExpressionId,
        reports: mut<Reports>): void {
        const data = partsAt(context, pattern);
        const elements = Elements.open(context, rows, pattern, id, reports);
        if (elements === null) {
            this.sound = false;
            return;
        }
        this.add(context, rows, pattern, elements.action, reports);
        let named: uint32 = 0;
        for (let position: uint32 = 0; position < data.items.count && !reports.stopped(); position += 1) {
            const node = itemAt(context, pattern, position);
            const item = context.bindings.syntax().production(node);
            if (is<RestPart>(item)) {
                const rest = taken(rows, node, elements.rest());
                this.target(context, rows, node, rest, reports);
            }
            if (!is<Part>(item)) continue;
            const other = item.other;
            const slot = elements.named(named);
            named += 1;
            if (other === null) {
                if (elements.action.counted) {
                    this.add(context, rows, node, new Expecting(elements.count(), position), reports);
                    const site = context.bindings.syntax().span(node);
                    fail(context, site, reports);
                }
                const element = elements.element(context, rows, node, slot);
                this.target(context, rows, node, element, reports);
            }
            else if (!elements.action.counted) this.refuse(context, issuePATTERN02, other.of(node), reports);
            else {
                const choice = elements.choice(context, rows, node, slot, position);
                this.chosen(context, rows, node, choice, reports);
            }
        }
    }

    // The statements of the pattern. Without them each name that has no value is refused, so that its uses have no finding.
    close(this: mut<Naming>, context: Context, rows: mut<TypedRows>, pattern: NodeId, reports: Reports): Sequence | null {
        if (this.sound && !reports.stopped()) return rows.pattern(this.statements);
        let names = new IdList<Node>();
        partNames(context.bindings.syntax(), pattern, names);
        for (let position: uint32 = 0; position < names.count(); position += 1) {
            if (!rows.locals.settled(names.at(position))) rows.locals.refuse(names.at(position));
        }
        return null;
    }
}

// `const { a, b } = value`.
export function named(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Written, reports: mut<Reports>): Sequence | null {
    const site = context.bindings.syntax().span(node);
    let naming = new Naming(rows, data.role.same(localLet));
    context.exits.openScope();
    naming.declared(context, rows, node, data, reports);
    const group = naming.close(context, rows, data.name.of(node), reports);
    closeScope(context, site, reports);
    return group;
}
