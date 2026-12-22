import { Arena } from "../base/arena.js";
import { legacyDefinitionName, legacyKind, legacyNameId, legacyOperatorKey, formClass, formConstructor,
    formField, formInterface, formStaticMethod, formTypeAlias } from "../syntax/legacy.js";
import { issueBIND01 } from "../diagnostics/codes.js";
import { Id } from "../base/id.js";
import { type DeclarationId, Declaration, Scopes } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { SlotOperator } from "../syntax/operators.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../platform/core.js";
import { createList, type List } from "../platform/list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Syntax } from "../syntax/tree.js";
import { Family, Heads, ValueBinding, TypeBinding } from "./links.js";
import { Captures } from "./locals.js";

export class StaticInput implements ImplicitlyCopyable {
    readonly binder: NodeId | null;
    constructor(binder: NodeId | null) { this.binder = binder; }
}

export const extentInput = new StaticInput(null);

export class InputSource implements ImplicitlyCopyable {
    readonly local: NodeId | null;
    readonly constant: DeclarationId | null;

    private constructor(local: NodeId | null, constant: DeclarationId | null) {
        this.local = local;
        this.constant = constant;
    }

    static fromLocal(site: NodeId): InputSource { return new InputSource(site, null); }
    static fromConstant(owner: DeclarationId): InputSource { return new InputSource(null, owner); }

    // A runtime parameter shadows outer constants but cannot supply a static term.
    static parameter(): InputSource { return new InputSource(null, null); }
}

export const parameterInput = InputSource.parameter();

export const absentValue = ValueBinding.absent();

export function sameOperatorFamily(left: Family, right: Family): boolean {
    return left.first.position === right.first.position;
}

export class OperatorGroup implements ImplicitlyCopyable {
    readonly tablePosition: uint32;
    readonly slot: SlotOperator;
    readonly family: Family;

    constructor(tablePosition: uint32, slot: SlotOperator, family: Family) {
        this.tablePosition = tablePosition;
        this.slot = slot;
        this.family = family;
    }
}

export class BindingRows {
    declarations: Arena<Declaration>;
    fieldSlots: Uint32Vector;
    fields: PairIndex;
    scopes: Scopes;
    heads: Heads;
    resolutions: Uint32Vector;
    variables: PairIndex;
    inputs: PairIndex;
    inputBinders: PairIndex;
    sources: List<InputSource>;
    members: PairIndex;
    staticMembers: PairIndex;
    decorators: PairIndex;
    operators: PairIndex;
    operatorGroups: List<OperatorGroup>;
    operatorMethods: PairIndex;
    parameters: PairIndex;
    wildcards: PairIndex;
    originTerms: PairIndex;
    captures: Captures;

    constructor(syntax: Syntax, prelude: boolean) {
        this.variables = new PairIndex();
        this.inputs = new PairIndex();
        this.inputBinders = new PairIndex();
        this.sources = createList<InputSource>();
        this.members = new PairIndex();
        this.staticMembers = new PairIndex();
        this.decorators = new PairIndex();
        this.operators = new PairIndex();
        this.operatorGroups = createList<OperatorGroup>();
        this.operatorMethods = new PairIndex();
        this.parameters = new PairIndex();
        this.wildcards = new PairIndex();
        this.originTerms = new PairIndex();
        this.captures = new Captures();
        const count = syntax.definitionCount();
        this.declarations = new Arena<Declaration>();
        this.fieldSlots = new Uint32Vector(count);
        this.fields = new PairIndex();
        this.scopes = new Scopes(syntax);
        this.heads = new Heads(syntax, prelude);
        this.resolutions = new Uint32Vector(syntax.count());
    }
}

export function heads(syntax: Syntax, rows: mut<BindingRows>, reports: mut<Reports>): boolean {
    const count = syntax.definitionCount();
    for (let position: uint32 = 0; position < count; position += 1) {
        const definition = syntax.definition(position);
        const name = legacyDefinitionName(syntax, definition);
        const kind = legacyKind(syntax, definition);
        const parent = syntax.containingDeclaration(position);
        const owner = parent === null ? null : new Id<Declaration>(parent);
        const id = rows.declarations.add(new Declaration(definition, name, owner, syntax.definitionEnd(position)));
        if (parent !== null && kind.same(formField)) {
            const slot = rows.fieldSlots.at(parent);
            rows.fields.insert(parent, slot, position);
            rows.fieldSlots.append(slot);
            rows.fieldSlots.replace(parent, slot + 1);
        } else rows.fieldSlots.append(0);
        if (parent !== null) {
            if (legacyOperatorKey(syntax, definition) !== null) continue;
            const slot: uint32 = kind.same(formConstructor) ? 0 : legacyNameId(syntax, name).position + 1;
            const previous = kind.same(formStaticMethod) ? rows.staticMembers.insert(parent, slot, position)
                : rows.members.insert(parent, slot, position);
            if (previous !== null) {
                const first = legacyDefinitionName(syntax, syntax.definition(previous));
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
            }
            if (kind.same(formField)) continue;
        }
        if (kind.same(formTypeAlias) || kind.same(formInterface) || kind.same(formClass)) {
            const previous = rows.heads.declareNamedType(legacyNameId(syntax, name), new TypeBinding(id, definition, null));
            if (previous !== null) {
                const first = legacyDefinitionName(syntax, previous.site);
                if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
                continue;
            }
            if (!kind.same(formClass)) continue;
        }
        if (parent !== null) continue;
        const conflict = rows.heads.declare(syntax, legacyNameId(syntax, name), id);
        if (conflict !== null) {
            const first = legacyDefinitionName(syntax, syntax.definition(conflict.position));
            if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
        }
    }
    rows.heads.close(syntax);
    return true;
}

export function bindParameters(syntax: Syntax, rows: mut<BindingRows>, declaration: DeclarationId, list: NodeId,
    reports: mut<Reports>): boolean {
    for (let slot: uint32 = 0; slot < syntax.childCount(list); slot += 1) {
        const site = syntax.child(list, slot);
        const name = syntax.child(site, 0);
        const key = legacyNameId(syntax, name).position;
        const prior = rows.variables.lookup(declaration.position, key);
        if (prior !== null) {
            const first = syntax.child(rows.heads.sourceType(prior).site, 0);
            if (!reports.report(Finding.plain(issueBIND01, syntax.span(name), syntax.span(first)))) return false;
            continue;
        }
        const code = rows.heads.declareType(new TypeBinding(declaration, site, slot));
        rows.variables.insert(declaration.position, key, code);
    }
    return true;
}
