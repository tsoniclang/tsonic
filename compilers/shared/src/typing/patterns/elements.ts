import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issuePATTERN02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { domainUInt32 } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { GapPart, Part, Parts, RestPart } from "../../syntax/nodes/parts.js";
import {
    kindAbsence,
    kindArray,
    kindBoolean,
    kindList,
    kindUInt32,
    kindUnion,
    lengthVaries,
} from "../../types/domains/domains.js";
import { relationLess } from "../../types/domains/operators.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { ownedPassing, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import { Subscript } from "../collections/arrays.js";
import type { TypedRows } from "../rows/body.js";
import { indexLimit } from "../rows/bounds.js";
import { noteFunction } from "../closures/callables.js";
import { Coalesce } from "../choices/coalesce.js";
import type { Context } from "../context/context.js";
import { fail } from "../branches/exits.js";
import { Comparison, Element, type ExpressionId, Read, Transfer, View } from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";
import { Local, type LocalId } from "../rows/locals.js";
import { offered } from "../rows/offers.js";
import { Request } from "../choices/operands.js";
import { refine, rights } from "../places/places.js";
import { property, ResourceMember } from "../resources/resources.js";
import { Expecting, ListParts, UnpackingList } from "../rows/statements.js";

function written(context: Context, rows: mut<TypedRows>, node: NodeId, position: uint32): ExpressionId {
    const type = context.headers.types().existingPrimitive(kindUInt32);
    return rows.expression(node, type, Scalar.number(domainUInt32, new NumericBits(0, 0, 0, position)));
}

// Whether there is an element at the position.
function exists(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    position: uint32,
    count: ExpressionId,
): ExpressionId {
    const index = written(context, rows, node, position);
    const type = context.headers.types().existingPrimitive(kindBoolean);
    return rows.expression(node, type, new Comparison(relationLess, domainUInt32, index, count));
}

function fallback(context: Context, rows: TypedRows, node: NodeId, present: ExpressionId): Request {
    const item = context.bindings.syntax().production(node);
    if (!is<Part>(item) || item.other === null) {
        throw new Error("Expected a default");
    }
    return new Request(item.other.of(node), rows.expressions.at(present).type, false);
}

// A part of a pattern of positions on a place.
export class PlacePart implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly position: uint32;

    constructor(node: NodeId, position: uint32) {
        this.node = node;
        this.position = position;
    }

    // What a position without a name asks of an array. An element that a list does not have is not missed there. False after a finding.
    reach(context: Context, rows: TypedRows, base: ExpressionId, reports: mut<Reports>): Expecting | boolean {
        const types = context.headers.types();
        const source = rows.expressions.at(base);
        if (!types.kind(source.type).same(kindArray)) {
            return true;
        }
        const extent = types.extent(source.type);
        const size = types.size(extent);
        if (size === null) {
            return new Expecting(extent, this.position, source.node);
        }
        const finding = indexLimit(context.bindings.syntax(), source.node, this.node, size, this.position);
        if (finding === null) {
            return true;
        }
        reports.report(move(finding));
        return false;
    }

    // The element, or the choice between it and its default. Null after a finding.
    select(
        context: mut<Context>,
        rows: mut<TypedRows>,
        base: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | Coalesce | null {
        const node = this.node;
        const position = this.position;
        const item = context.bindings.syntax().production(node);
        const other = is<Part>(item) ? item.other : null;
        const source = rows.expressions.at(base);
        if (other === null || !lengthVaries(context.headers.types().kind(source.type))) {
            const index = written(context, rows, node, position);
            const element = new Subscript(node, false).select(context, rows, base, index, reports);
            if (element === null) {
                return null;
            }
            if (other !== null) {
                reports.report(Finding.plain(issuePATTERN02, context.bindings.syntax().span(other.of(node)), null));
                return null;
            }
            const form = rows.expressions.at(element).meaning;
            if (is<Element>(form) && form.bound !== null) {
                rows.fail(element);
                const site = context.bindings.syntax().span(node);
                fail(context, site, reports);
            }
            const refined = refine(context, rows, element, reports);
            return noteFunction(context, rows, refined);
        }
        const offer = offered(context.headers.types(), source.type, "len");
        if (offer === null) {
            throw new Error("A list without a count");
        }
        const type = context.headers.types().argument(source.type, 0);
        const access = new Rights(source.node, ownedPassing, rights(context, rows, source).writable, false);
        const count = property(context, rows, node, new ResourceMember(offer, base), reports);
        if (count === null) {
            return null;
        }
        const test = exists(context, rows, node, position, count);
        const index = written(context, rows, node, position);
        const element = rows.expression(node, type, new Element(base, index, position, null, access));
        return new Coalesce(test, element, fallback(context, rows, node, element));
    }
}

// The locals for the elements of a value that is taken apart.
export class Elements implements ImplicitlyCopyable {
    readonly action: UnpackingList;
    private readonly type: TypeId;
    // The length of an array that only an instance knows.
    private readonly extent: TypeId | null;

    private constructor(action: UnpackingList, type: TypeId, extent: TypeId | null) {
        this.action = action;
        this.extent = extent;
        this.type = type;
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        pattern: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): Elements | null {
        const syntax = context.bindings.syntax();
        const data = syntax.production(pattern);
        if (!is<Parts>(data)) {
            throw new Error("Expected a pattern");
        }
        const row = rows.expressions.at(id);
        const types = context.headers.types();
        const counted = lengthVaries(types.kind(row.type));
        const extent = counted ? null : types.extent(row.type);
        const size = extent === null ? null : types.size(extent);
        const first = rows.positions.count();
        let width: uint32 = 0;
        let rest = false;
        let valid = true;
        for (let position: uint32 = 0; position < data.items.count; position += 1) {
            const node = syntax.child(pattern, data.items.first + position);
            const item = syntax.production(node);
            if (is<RestPart>(item)) {
                rest = true;
                continue;
            }
            const finding = indexLimit(syntax, row.node, node, size, position);
            if (finding !== null) {
                reports.report(move(finding));
                valid = false;
            }
            width += 1;
            if (!is<GapPart>(item)) {
                rows.positions.append(position);
            }
        }
        if (!valid) {
            return null;
        }
        const count = rows.positions.count() - first;
        const element = types.argument(row.type, 0);
        const owes = !supportsCopy(types, context.declared(element), implicitCopy, reports, syntax.span(pattern));
        if (reports.stopped()) {
            return null;
        }
        // Without a rest a list can have more elements than the pattern has positions.
        const left = count !== width || (!rest && (size === null || size > width));
        const shape = new ListParts(width, first, count, owes && left, rest);
        const elements = new Elements(
            new UnpackingList(id, rows.locals.count(), counted, shape),
            element,
            size === null ? extent : null,
        );
        return elements.hide(context, rows, pattern, reports) ? elements : null;
    }

    private hide(context: mut<Context>, rows: mut<TypedRows>, pattern: NodeId, reports: mut<Reports>): boolean {
        let types = context.headers.editTypes();
        const number = types.existingPrimitive(kindUInt32);
        let slot = this.type;
        if (this.action.counted) {
            rows.locals.hide(new Local(pattern, null, number, ownedPassing, false));
            let arms = new IdList<TypeRow>();
            arms.append(this.type);
            arms.append(types.existingPrimitive(kindAbsence));
            const either = types.union(arms, reports, context.bindings.syntax().span(pattern));
            if (either === null) {
                return false;
            }
            slot = either;
        }
        const parts = this.action.parts;
        for (let position: uint32 = 0; position < parts.count; position += 1) {
            rows.locals.hide(new Local(pattern, null, slot, ownedPassing, false));
        }
        let inside = new IdList<TypeRow>();
        inside.append(this.type);
        const list = types.library(kindList, inside);
        if (parts.skips) {
            rows.locals.hide(new Local(pattern, null, list, ownedPassing, false));
        }
        if (parts.rest) {
            rows.locals.hide(new Local(pattern, null, list, ownedPassing, false));
        }
        return true;
    }

    // What the position needs, if that is not known.
    expected(rows: TypedRows, position: uint32, gap: boolean): Expecting | null {
        const extent = this.extent;
        const source = rows.expressions.at(this.action.source).node;
        if (extent !== null) {
            return new Expecting(extent, position, source);
        }
        return gap || !this.action.counted ? null : new Expecting(this.count(), position, source);
    }

    count(): LocalId {
        return new Id<Local>(this.action.first);
    }
    named(position: uint32): LocalId {
        const before: uint32 = this.action.counted ? 1 : 0;
        return new Id<Local>(this.action.first + before + position);
    }
    rest(): LocalId {
        return new Id<Local>(this.action.first + this.action.filled() - 1);
    }

    // The element that is there.
    element(context: Context, rows: mut<TypedRows>, node: NodeId, slot: LocalId): ExpressionId {
        const type = rows.locals.at(slot).type;
        let place = rows.expression(node, type, new Read(slot));
        if (!type.same(this.type)) {
            const access = rights(context, rows, rows.expressions.at(place));
            const payload = !context.headers.types().kind(this.type).same(kindUnion);
            place = rows.expression(node, this.type, new View(place, payload, access));
        }
        return rows.expression(node, this.type, new Transfer(place, true));
    }

    choice(context: Context, rows: mut<TypedRows>, node: NodeId, slot: LocalId, position: uint32): Coalesce {
        const number = context.headers.types().existingPrimitive(kindUInt32);
        const count = rows.expression(node, number, new Read(this.count()));
        const test = exists(context, rows, node, position, count);
        const element = this.element(context, rows, node, slot);
        return new Coalesce(test, element, fallback(context, rows, node, element));
    }
}
