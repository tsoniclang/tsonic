import { defaultOf } from "../../names/bindings/arguments.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { headOf, typeParameters } from "../../names/bindings/inputs.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { TypeBinder } from "../../names/declarations/symbol.js";
import type { TypeStep } from "../../names/resolution/type-order.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { issueKIND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount, type List } from "../../platform/list.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import { TypeParameter } from "../../syntax/nodes/type-syntax.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeRow } from "../../types/rows/type-rows.js";
import type { SignatureFormation } from "../types/annotations.js";

const lastOnes = "Behind a type parameter with a default each one needs a default.";
const onlyBefore = "A default can use only the type parameters before it.";
const constructorDefault = "A type parameter for a type constructor has no default.";

// Notes which parameters have a default, before any type is formed. The order has none that needs itself.
export function expectDefaults(bindings: Bindings, order: List<TypeStep>, types: mut<Types>): void {
    const syntax = bindings.syntax();
    for (let position: uint32 = 0; position < bindings.count(); position += 1) {
        const id = bindings.declarationAt(position);
        const list = typeParameters(syntax, bindings.definition(id));
        for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
            if (defaultOf(syntax, syntax.child(list, slot)) !== null) {
                types.bounds.expectDefault(id, slot);
            }
        }
    }
    for (let position: uint32 = 0; position < rowCount(order); position += 1) {
        const step = rowAt(order, position);
        const list = step.defaults ? typeParameters(syntax, bindings.definition(step.declaration)) : null;
        for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
            const binder = syntax.child(list, slot);
            const written = defaultOf(syntax, binder);
            if (written !== null) {
                types.layouts.declareDefault(binder, written);
            }
        }
    }
}

// The first name in the default that stands for its own parameter or for one behind it.
function tooEarly(bindings: Bindings, id: DeclarationId, slot: uint32, written: NodeId): NodeId | null {
    const end = bindings.syntax().subtreeEnd(written);
    for (let position = written.position; position < end; position += 1) {
        const name = new Id<Node>(position);
        const target = bindings.sourceType(name);
        if (is<TypeBinder>(target) && target.declaration.owner.same(id) && target.position >= slot) {
            return name;
        }
    }
    return null;
}

// Whether the bound asks for a type constructor.
function takesConstructor(bindings: Bindings, binder: NodeId): boolean {
    const syntax = bindings.syntax();
    const data = syntax.production(binder);
    if (!is<TypeParameter>(data) || data.bounds.count !== 1) {
        return false;
    }
    const role = bindings.coreType(headOf(syntax, syntax.child(binder, data.bounds.first)));
    return role !== null && role.isConstructorBound();
}

// Forms the default types of a declaration. False if no finding is taken any more.
export function formDefaults(
    bindings: Bindings,
    id: DeclarationId,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    const list = typeParameters(syntax, bindings.definition(id));
    let before: NodeId | null = null;
    let own = new IdList<TypeRow>();
    for (let slot: uint32 = 0; list !== null && slot < syntax.childCount(list); slot += 1) {
        const binder = syntax.child(list, slot);
        const written = defaultOf(syntax, binder);
        if (written === null) {
            if (
                before !== null &&
                !reports.report(Finding.hinted(issueKIND01, syntax.span(binder), syntax.span(before), lastOnes))
            ) {
                return false;
            }
        } else {
            before = binder;
            const early = tooEarly(bindings, id, slot, written);
            if (early !== null || takesConstructor(bindings, binder)) {
                const advice = early === null ? constructorDefault : onlyBefore;
                if (
                    !reports.report(
                        Finding.hinted(issueKIND01, syntax.span(early ?? written), syntax.span(binder), advice),
                    )
                ) {
                    return false;
                }
            } else if (!formation.defaultType(bindings, binder, own, types, reports) && reports.stopped()) {
                return false;
            }
        }
        own.append(types.parameter(id, slot));
    }
    return !reports.stopped();
}
