import { omissions } from "../inputs/kinds.js";
// The parts of the result of an external operation, in the order in which its declaration writes them. An alias is opened at
// each use. Nothing is counted in a closed type, where two parts can have become one.
import { chargeHeaders } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { IdList } from "../../base/identity/list.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { parameters, typeParameterCount } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { DeclaredType, type TypeBinding } from "../../names/declarations/symbol.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { sequenceRecord } from "../../syntax/tokens/declaration-roles.js";
import { Routine, TypeAlias } from "../../syntax/nodes/declaration.js";
import { primitiveSelfType, type Primitive, typeNameRole } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Identifier } from "../../syntax/nodes/production.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import {
    ArrayType,
    FunctionType,
    GroupedType,
    TypeApplication,
    TypeSequence,
    IntersectionType,
    UnionType,
} from "../../syntax/nodes/type-syntax.js";
import type { Environment } from "../../types/rows/environments.js";
import type { Types } from "../../types/formation/formation.js";
import { mutableMode, valueMode } from "../../types/rows/origins.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";
import { givenAt } from "../inputs/loan-contents.js";
import { Place } from "../types/publication.js";

// One use of an alias with type arguments.
class Use implements ImplicitlyCopyable {
    readonly owner: DeclarationId;
    readonly application: NodeId;
    // The use in whose text the arguments stand.
    readonly outer: uint32 | null;
    readonly environment: Environment;

    constructor(owner: DeclarationId, application: NodeId, outer: uint32 | null, environment: Environment) {
        this.owner = owner;
        this.application = application;
        this.outer = outer;
        this.environment = environment;
    }
}

class Cursor implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly use: uint32 | null;

    constructor(node: NodeId, use: uint32 | null) {
        this.node = node;
        this.use = use;
    }
}

class Reader {
    private readonly site: Span;
    private uses: List<Use>;
    private pending: List<Cursor>;
    private numbered: uint32;
    places: List<Place>;

    constructor(site: Span) {
        this.site = site;
        this.uses = createList<Use>();
        this.pending = createList<Cursor>();
        this.numbered = 0;
        this.places = createList<Place>();
    }

    private push(this: mut<Reader>, node: NodeId, use: uint32 | null): void {
        appendRow(this.pending, new Cursor(node, use));
    }

    // The last one is pushed first, so that the parts come in the order of the text.
    private pushAll(this: mut<Reader>, syntax: Syntax, cursor: Cursor, first: uint32, count: uint32): void {
        for (let slot = count; slot > 0; slot -= 1) {
            this.push(syntax.child(cursor.node, first + slot - 1), cursor.use);
        }
    }

    // The types of the fields of a record, in the order of the text and not of the record.
    private fields(this: mut<Reader>, syntax: Syntax, cursor: Cursor): void {
        for (let slot = syntax.childCount(cursor.node); slot > 0; slot -= 1) {
            this.push(syntax.child(syntax.child(cursor.node, slot - 1), 1), cursor.use);
        }
    }

    // The type of a node, with the arguments of the aliases around it. Null if the work is refused.
    private typeOf(headers: mut<Headers>, cursor: Cursor, reports: mut<Reports>): TypeId | null {
        const type = headers.typeAt(cursor.node);
        const use = cursor.use;
        if (type === null) {
            throw new Error("Missing type");
        }
        if (use === null) {
            return type;
        }
        const environment = rowAt(this.uses, use).environment;
        return headers.project(environment, type, reports, this.site);
    }

    // A part that the text does not open.
    private rest(
        this: mut<Reader>,
        headers: mut<Headers>,
        cursor: Cursor,
        given: boolean,
        reports: mut<Reports>,
    ): boolean {
        const type = this.typeOf(headers, cursor, reports);
        if (type === null) {
            return false;
        }
        appendRow(this.places, new Place(null, type, valueMode, given));
        return true;
    }

    private callable(
        this: mut<Reader>,
        bindings: Bindings,
        headers: mut<Headers>,
        cursor: Cursor,
        form: FunctionType,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const list = parameters(syntax, cursor.node);
        if (list === null) {
            throw new Error("Expected function type");
        }
        for (let slot: uint32 = 0; slot < list.count; slot += 1) {
            if (!reports.admitWork(chargeHeaders, 1, this.site)) {
                return false;
            }
            const parameter = syntax.child(cursor.node, list.first + slot);
            const type = this.typeOf(headers, new Cursor(parameter, cursor.use), reports);
            if (type === null) {
                return false;
            }
            const access = headers.parameterAccess(syntax, parameter).local();
            appendRow(this.places, new Place(this.numbered, type, access, false));
            this.numbered += 1;
        }
        this.push(form.result.of(cursor.node), cursor.use);
        return true;
    }

    private alias(
        this: mut<Reader>,
        bindings: Bindings,
        headers: mut<Headers>,
        cursor: Cursor,
        target: DeclaredType,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const form = syntax.production(target.site);
        if (!is<TypeAlias>(form)) {
            return this.rest(headers, cursor, false, reports);
        }
        const body = form.target.of(target.site);
        if (typeParameterCount(syntax, target.site) === 0) {
            this.push(body, null);
            return true;
        }
        let actuals = new IdList<TypeRow>();
        for (let slot: uint32 = 1; slot < syntax.childCount(cursor.node); slot += 1) {
            if (!reports.admitWork(chargeHeaders, 1, this.site)) {
                return false;
            }
            const actual = this.typeOf(headers, new Cursor(syntax.child(cursor.node, slot), cursor.use), reports);
            if (actual === null) {
                return false;
            }
            actuals.append(actual);
        }
        if (!headers.complete(omissions(syntax, target.owner), actuals, reports, this.site)) {
            return false;
        }
        const environment = headers.editTypes().environment(target.owner, actuals, null);
        const use = rowCount(this.uses);
        appendRow(this.uses, new Use(target.owner, cursor.node, cursor.use, environment));
        this.push(body, use);
        return true;
    }

    private declared(
        this: mut<Reader>,
        bindings: Bindings,
        headers: mut<Headers>,
        cursor: Cursor,
        target: TypeBinding,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        if (is<DeclaredType>(target)) {
            return this.alias(bindings, headers, cursor, target, reports);
        }
        const source = target.declaration;
        const at = cursor.use;
        if (at !== null && !is<TypeApplication>(syntax.production(cursor.node))) {
            const use: Use = rowAt(this.uses, at);
            if (use.owner.same(source.owner)) {
                const given = givenAt(syntax, headers.types().layouts, use.application, source.site, target.position);
                if (given === null) {
                    throw new Error("Missing type argument");
                }
                this.push(given.node, given.omitted ? at : use.outer);
                return true;
            }
        }
        return this.rest(headers, cursor, false, reports);
    }

    private named(
        this: mut<Reader>,
        bindings: Bindings,
        headers: mut<Headers>,
        cursor: Cursor,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const node = cursor.node;
        const applied = is<TypeApplication>(syntax.production(node));
        const head = applied ? syntax.child(node, 0) : node;
        const target = bindings.sourceType(head);
        if (target !== null) {
            return this.declared(bindings, headers, cursor, target, reports);
        }
        const role = bindings.coreType(head);
        if (role === null || !applied) {
            return true;
        }
        // The other inputs of `borrow`, `mut` and `origins` are names of origins.
        const count: uint32 = role.isLibrary() ? syntax.childCount(node) - 1 : 1;
        this.pushAll(syntax, cursor, 1, count);
        return true;
    }

    private visit(
        this: mut<Reader>,
        bindings: Bindings,
        headers: mut<Headers>,
        cursor: Cursor,
        reports: mut<Reports>,
    ): boolean {
        const syntax = bindings.syntax();
        const node = cursor.node;
        const form = syntax.production(node);
        if (is<FunctionType>(form)) {
            return this.callable(bindings, headers, cursor, form, reports);
        }
        if (is<TypeApplication>(form) || (is<Identifier>(form) && form.role.same(typeNameRole))) {
            return this.named(bindings, headers, cursor, reports);
        }
        if (is<Primitive>(form) && form.same(primitiveSelfType)) {
            return this.rest(headers, cursor, false, reports);
        }
        if (is<GroupedType>(form)) {
            this.push(form.inner.of(node), cursor.use);
        } else if (is<IntersectionType>(form)) {
            this.push(syntax.child(node, 0), cursor.use);
        } else if (is<ArrayType>(form)) {
            this.push(form.element.of(node), cursor.use);
        } else if (is<TypeSequence>(form) && form.role.same(sequenceRecord)) {
            this.fields(syntax, cursor);
        } else if (is<UnionType>(form)) {
            this.pushAll(syntax, cursor, form.members.first, form.members.count);
        }
        return true;
    }

    finish(this: owned<Reader>): List<Place> {
        const empty = createList<Place>();
        const places = move(this.places);
        this.places = move(empty);
        return move(places);
    }

    // False if the work is refused.
    read(this: mut<Reader>, bindings: Bindings, headers: mut<Headers>, result: NodeId, reports: mut<Reports>): boolean {
        this.push(result, null);
        while (rowCount(this.pending) !== 0) {
            const cursor = popRow(this.pending);
            if (!reports.admitWork(chargeHeaders, 1, this.site) || !this.visit(bindings, headers, cursor, reports)) {
                return false;
            }
        }
        return true;
    }
}

// What the program changes in a result that belongs to the object, the object has.
function fromReceiver(types: Types, signature: TypeId): boolean {
    const binding = types.resultBinding(signature);
    if (!binding.access.same(mutableMode)) {
        return false;
    }
    for (let index: uint32 = 0; index < binding.count(); index += 1) {
        if (binding.at(index).parameter === null) {
            return true;
        }
    }
    return false;
}

// Null if the work is refused.
export function resultPlaces(
    bindings: Bindings,
    headers: mut<Headers>,
    declaration: DeclarationId,
    signature: TypeId,
    reports: mut<Reports>,
): List<Place> | null {
    const syntax = bindings.syntax();
    const node = bindings.definition(declaration);
    const form = syntax.production(node);
    const type = headers.types().resultType(signature);
    const reached = fromReceiver(headers.types(), signature);
    let reader = new Reader(syntax.span(node));
    // A constructor has no written result.
    if (!is<Routine>(form)) {
        appendRow(reader.places, new Place(null, type, valueMode, false));
    } else if (!reader.read(bindings, headers, form.written().of(node), reports)) {
        return null;
    }
    if (reached) {
        appendRow(reader.places, new Place(null, type, valueMode, true));
    }
    return move(reader).finish();
}
