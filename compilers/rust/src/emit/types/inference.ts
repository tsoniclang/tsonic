import type { Id } from "@base/identity/id";
import type { InstanceId } from "@core/storage/key";
import { is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { optionalPayload } from "@program/types/type-contents";
import { kindBlock, kindList, kindNominal, kindRecord, kindUnion } from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { openJoin } from "../../layout/joins.js";
import { DirectField } from "../../tree/choices.js";
import {
    type Expression,
    TextValue,
    Address,
    Field,
    Invoke,
    Load,
    Truth,
    Variable as Local,
} from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import type { Source } from "../frame/source.js";
import { Forms } from "./typing.js";

export function ownerCount(page: Source, id: InstanceId): uint32 {
    const owner = page.program.instance(id).application.owner;
    return owner === null ? 0 : page.layout.families.arity(page.program, owner);
}

// A typed place or scalar fixes its own type without the callee's help.
// Contextual constructors such as None and an empty Vec do not.
function determines(tree: Tree, id: Id<Expression>): boolean {
    const value = tree.expressionAt(id);
    if (is<Address>(value)) {
        return determines(tree, value.place);
    }
    if (is<Load>(value)) {
        return value.safe && determines(tree, value.pointer);
    }
    if (is<Field>(value)) {
        return is<DirectField>(value.storage);
    }
    return is<Literal | TextValue | Truth | Local | Invoke>(value);
}

function constrains(forms: Forms, id: InstanceId, open: TypeId, closed: TypeId, slot: uint32): boolean {
    const shape = forms.program.types.at(open).shape;
    if (is<Variable>(shape)) {
        const position = forms.layout.families.binder(forms.program, id, open);
        return position !== null && position === slot;
    }
    if (openJoin(forms.program, open)) {
        // A projected associated type is not injective.
        return false;
    }
    const kind = forms.program.types.kind(open);
    const payload = optionalPayload(forms.program, open);
    if (payload !== null) {
        const value = optionalPayload(forms.program, closed);
        return value !== null && constrains(forms, id, payload, value, slot);
    }
    if (
        !kind.same(kindList) &&
        !kind.same(kindBlock) &&
        !(
            (kind.same(kindNominal) || kind.same(kindRecord) || kind.same(kindUnion)) &&
            forms.layout.families.applied(closed)
        )
    ) {
        return false;
    }
    const count = forms.layout.families.arity(forms.program, closed);
    for (let i: uint32 = 0; i < count; i += 1) {
        const child = forms.layout.families.argument(forms.program, closed, open, i);
        const actual = forms.layout.families.argument(forms.program, closed, closed, i);
        if (constrains(forms, id, child, actual, slot)) {
            return true;
        }
    }
    return false;
}

export function inferred(
    tree: Tree,
    page: Source,
    id: InstanceId,
    inputs: Run<Expression>,
    forOwner: boolean,
): boolean {
    const body = page.layout.families.written.body(id);
    const offset: uint32 = body.signature.receiver === null ? 0 : 1;
    const size = rowCount(body.signature.parameters);
    if (size + offset !== inputs.count) {
        return false;
    }
    const width = ownerCount(page, id);
    const start: uint32 = forOwner ? 0 : width;
    const count = forOwner ? width : page.program.instance(id).application.actuals.count;
    const forms = new Forms(page.program, page.layout);
    for (let slot: uint32 = 0; slot < count; slot += 1) {
        if (!page.layout.families.varying(id, start + slot)) {
            if (forOwner) {
                return false;
            }
            continue;
        }
        let found = false;
        for (let i: uint32 = 0; i < size; i += 1) {
            const parameter = body.binding(rowAt(body.signature.parameters, i));
            const open = parameter.declared;
            const first = page.layout.families.groups().instance(id);
            if (
                parameter.mode.read() &&
                is<Variable>(page.program.types.at(parameter.type).shape) &&
                (page.layout.families.bounds.addsRead(first, start + slot) ||
                    page.layout.families.bounds.projectsRead(first, start + slot))
            ) {
                continue;
            }
            if (
                open !== null &&
                constrains(forms, id, open, parameter.type, start + slot) &&
                determines(tree, tree.expressions.item(inputs, offset + i))
            ) {
                found = true;
                break;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
}
