// What a class of a library is: its category, and whether its values can be compared or go to other threads.
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueEXTERNAL01, issueEXTERNAL02 } from "../diagnostics/codes.js";
import { chargeHeaders } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { headOf } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import type { ThreadCapability } from "../names/standard.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import { Category, categoryHandle, categoryOwner, categoryValue, categoryView, ContainsNothing, Crossing, Identity,
    ofClass } from "../source/facts.js";
import type { Item } from "../source/items.js";
import type { Span } from "../source/span.js";
import { contractExternalClass } from "../syntax/declaration-roles.js";
import { Contract, Field } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import type { Syntax } from "../syntax/tree.js";
import { kindAbsence, kindBoolean, kindCallable, kindNever, kindNominal, kindString, kindUnion, kindVoid, numeric } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { children } from "../types/substitution.js";
import { Signature, type TypeId, type TypeRow } from "../types/type-rows.js";
import type { Annotations } from "./type-syntax.js";

export class ClassRule implements ImplicitlyCopyable {
    readonly category: Category;
    // Every copy names the same object, so two of them can be compared.
    readonly identity: boolean;
    // Why no program can have a value of it yet, or null.
    readonly unsupported: string | null;

    constructor(category: Category, identity: boolean, unsupported: string | null) {
        this.category = category;
        this.identity = identity;
        this.unsupported = unsupported;
    }

    // One name for something of the platform, or a copy of all of it.
    handle(): boolean { return this.category.same(categoryHandle); }
    copied(): boolean { return this.category.same(categoryHandle) || this.category.same(categoryValue); }
}

// Nothing is stated about a file for all targets that is not in force.
function externalClass(syntax: Syntax, node: NodeId): boolean {
    if (syntax.outlined(node)) return false;
    const data = syntax.production(node);
    return is<Contract>(data) && data.role.same(contractExternalClass);
}

// What is stated about the class as a whole.
class Stated {
    category: Category | null;
    // It has no loan and nothing of a type parameter.
    plain: boolean;
    identity: boolean;
    // Whether another thread can have it depends on a type parameter.
    conditional: boolean;

    constructor(item: Item) {
        this.category = null;
        this.plain = false;
        this.identity = false;
        this.conditional = false;
        for (let position: uint32 = 0; position < item.count(); position += 1) {
            const fact = item.at(position).fact;
            if (is<Category>(fact)) this.category = fact;
            else if (is<ContainsNothing>(fact)) this.plain = true;
            else if (is<Identity>(fact)) this.identity = fact.possible;
            else if (is<Crossing>(fact) && fact.possible === null) this.conditional = true;
        }
    }
}

function itemOf(syntax: Syntax, node: NodeId): uint32 | null { return syntax.items.placed(node.position); }

// An interface needs to know which function supplies which requirement.
function satisfies(bindings: Bindings, node: NodeId, data: Contract): boolean {
    if (data.header.implementations === null) return false;
    const syntax = bindings.syntax();
    const list = data.header.implementations.of(node);
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        if (bindings.coreType(headOf(syntax, syntax.child(list, slot))) === null) return true;
    }
    return false;
}

function missing(bindings: Bindings, node: NodeId, stated: Stated): string | null {
    const data = bindings.syntax().production(node);
    const category = stated.category;
    if (category === null || !is<Contract>(data)) return null;
    if (category.same(categoryOwner)) return "a class that the library releases is not supported yet";
    if (category.same(categoryView)) return "a class with a loan is not supported yet";
    if (data.header.parameters !== null || stated.conditional) return "a class of a library with type parameters is not supported yet";
    return satisfies(bindings, node, data) ? "a class of a library with an interface is not supported yet" : null;
}

// Null for a class of the program, and for one without a category.
export function ruleOf(bindings: Bindings, owner: DeclarationId): ClassRule | null {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    if (!externalClass(syntax, node)) return null;
    const position = itemOf(syntax, node);
    if (position === null) return null;
    const stated = new Stated(syntax.items.at(position));
    const category = stated.category;
    if (category === null) return null;
    return new ClassRule(category, stated.identity, missing(bindings, node, stated));
}

// The statements about the class and its head agree. Its members have rules of their own.
export function checkClass(bindings: Bindings, owner: DeclarationId, types: Types, type: TypeId, reports: mut<Reports>): boolean {
    const syntax: borrow<Syntax> = bindings.syntax();
    const node = bindings.definition(owner);
    if (!externalClass(syntax, node)) return true;
    const position = itemOf(syntax, node);
    const site = syntax.span(node);
    if (position === null) return reports.report(Finding.plain(issueEXTERNAL01, site, null));
    const item = syntax.items.at(position);
    if (!reports.admitWork(chargeHeaders, item.count(), site)) return false;
    let fits = true;
    for (let slot: uint32 = 0; slot < item.count(); slot += 1) if (!ofClass(item.at(slot).fact)) fits = false;
    const stated = new Stated(item);
    const category = stated.category;
    if (category === null) fits = false;
    else {
        const implicit = types.nominalCapability(type).implicit();
        const value = category.same(categoryValue);
        const handle = category.same(categoryHandle);
        if (implicit !== (value || handle)) fits = false;
        if (handle && (!stated.plain || bindings.fieldCount(owner) !== 0)) fits = false;
        if (stated.identity && !handle) fits = false;
    }
    return fits || reports.report(Finding.plain(issueEXTERNAL02, site, null));
}

// Numbers, truth values, texts, handles, and values made of these.
function plain(bindings: Bindings, types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    if (kind.same(kindUnion)) {
        for (let arm: uint32 = 0; arm < types.alternativeCount(type); arm += 1) {
            if (!plain(bindings, types, types.alternative(type, arm))) return false;
        }
        return true;
    }
    if (kind.same(kindNominal)) {
        const rule = ruleOf(bindings, types.nominalOwner(type));
        return rule !== null && rule.copied() && rule.unsupported === null;
    }
    return numeric(kind) !== null || kind.same(kindBoolean) || kind.same(kindString) || kind.same(kindAbsence);
}

// What can be a type argument of an operation of a library. The statements about an input say what happens to a function.
export function crossesLibrary(bindings: Bindings, types: Types, type: TypeId): boolean {
    const kind = types.kind(type);
    return kind.same(kindCallable) || kind.same(kindVoid) || kind.same(kindNever) || plain(bindings, types, type);
}

// A copy of a value is made field by field, so each field has to be one that the platform can copy too.
export function checkValues(bindings: Bindings, types: Types, annotations: Annotations, reports: mut<Reports>): boolean {
    const syntax: borrow<Syntax> = bindings.syntax();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const node = bindings.definition(id);
        const parent = bindings.parent(id);
        if (parent === null || !is<Field>(syntax.production(node)) || !externalClass(syntax, bindings.definition(parent))) continue;
        const type = annotations.get(node);
        if (type === null) continue;
        const place = itemOf(syntax, node);
        const said: uint32 = place === null ? 0 : syntax.items.at(place).count();
        if (said === 0 && plain(bindings, types, type)) continue;
        if (!reports.report(Finding.plain(issueEXTERNAL02, syntax.span(node), syntax.span(bindings.nameNode(parent))))) return false;
    }
    return true;
}

// Whether a value of the class can go to another thread, or be read there. Null for a class of the program.
export function crosses(syntax: Syntax, node: NodeId, capability: ThreadCapability): boolean | null {
    if (!externalClass(syntax, node)) return null;
    const position = itemOf(syntax, node);
    if (position === null) return false;
    const item = syntax.items.at(position);
    for (let slot: uint32 = 0; slot < item.count(); slot += 1) {
        const fact = item.at(slot).fact;
        if (is<Crossing>(fact) && fact.sends === capability.send) return fact.possible ?? false;
    }
    return false;
}

// Why an operation cannot be used yet: a class without support is somewhere in its signature.
export function refusedClass(bindings: Bindings, types: Types, first: IdList<TypeRow>, reports: mut<Reports>,
    site: Span): string | null {
    let pending = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < first.count(); slot += 1) pending.append(first.at(slot));
    let seen = new PairIndex();
    while (pending.count() !== 0) {
        const type = pending.pop();
        if (seen.insert(type.position, 0, 0) !== null) continue;
        if (!reports.admitWork(chargeHeaders, 1, site)) return null;
        if (types.kind(type).same(kindNominal)) {
            const rule = ruleOf(bindings, types.nominalOwner(type));
            if (rule !== null && rule.unsupported !== null) return rule.unsupported;
        }
        const shape = types.at(type).shape;
        if (is<Signature>(shape)) pending.append(shape.result);
        const parts = children(shape);
        if (parts === null) continue;
        for (let slot: uint32 = 0; slot < parts.count; slot += 1) pending.append(types.argument(parts, slot));
    }
    return null;
}
