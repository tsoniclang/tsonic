import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type BindingRef } from "@core/bodies/structure";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import { type Binding, ConstructorBody, type SelectedBody } from "@program/targets/control/bodies";
import { cell } from "../../layout/loans/forms.js";
import { replaceable } from "../../layout/model/shape.js";
import { Binding as Native } from "../../tree/binding.js";
import { Element, type Expression, Reference } from "../../tree/expression.js";
import { keywordThis } from "../../tree/literal.js";
import { type ExpressionId, integer, reference } from "./expression.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

function allocate(link: mut<Link>, wanted: string | null, fixed: boolean): ExpressionId {
    const id = link.tree.bindings.add(new Native(wanted));
    if (fixed) {
        link.settle(id);
    }
    return reference(link.tree, id);
}

export function named(link: Link, value: ExpressionId): Id<Native> {
    const row = link.tree.expressions.at(value);
    if (!is<Reference>(row)) {
        throw new Error("Expected native binding");
    }
    return row.binding;
}

// Captures are in signature order. Binding positions need not be contiguous.
function captures(source: Source): Uint32Vector {
    const inputs: borrow<List<BindingRef>> = source.body.signature.captures;
    let positions = zeros(rowCount(source.body.bindings));
    let index: uint32 = 1;
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        const id = rowAt(inputs, i);
        const row = binding(source.body, id);
        positions.replace(id.position, index);
        const width: uint32 = replaceable(source.program.types, row.type, row.mode.local()) ? 2 : 1;
        index += width;
    }
    return move(positions);
}

export class Homes {
    private readonly owner: uint32;
    private readonly values: IdList<Expression>;
    private readonly bases: IdList<Expression>;
    private readonly keys: Uint32Vector;

    constructor(link: mut<Link>, source: Source) {
        const body: borrow<SelectedBody> = source.body;
        const form = body.form;
        const slots = captures(source);
        let values = new IdList<Expression>();
        let bases = new IdList<Expression>();
        let keys = zeros(rowCount(body.bindings));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            const captured = slots.at(i);
            const keyed = replaceable(source.program.types, row.type, row.mode.local());
            const boxed = cell(row);
            let base: ExpressionId;
            let key: ExpressionId | null = null;
            if (captured !== 0) {
                const creation = link.creation();
                if (creation === null) {
                    throw new Error("Missing lexical creation");
                }
                base = creation.captures.at(captured - 1);
                if (keyed) {
                    key = creation.captures.at(captured);
                }
            } else if (
                (is<ConstructorBody>(form) &&
                    form.receiver.position === i &&
                    source.layout.classes.maker(row.type) !== null) ||
                (source.layout.classes.method(body.number) &&
                    body.signature.receiver !== null &&
                    body.signature.receiver.position === i)
            ) {
                base = link.tree.expressions.add(keywordThis);
            } else {
                base = allocate(link, row.name, boxed || !row.mutable);
                if (keyed) {
                    key = allocate(link, "key", !row.mutable);
                }
            }
            if (boxed) {
                key = integer(link.tree, 0);
            }
            bases.append(base);
            if (key !== null) {
                keys.replace(i, key.position + 1);
                values.append(link.tree.expressions.add(new Element(base, key)));
            } else {
                values.append(base);
            }
        }
        this.owner = body.owner.serial;
        this.values = move(values);
        this.bases = move(bases);
        this.keys = move(keys);
    }

    private index(id: BindingRef): uint32 {
        if (id.owner.serial !== this.owner) {
            throw new Error("Binding belongs to a different native routine");
        }
        return id.position;
    }

    value(id: BindingRef): ExpressionId {
        return this.values.at(this.index(id));
    }

    key(id: BindingRef): ExpressionId | null {
        const key = this.keys.at(this.index(id));
        return key === 0 ? null : new Id<Expression>(key - 1);
    }

    base(id: BindingRef): ExpressionId {
        return this.bases.at(this.index(id));
    }
}

export function retained(): List<BindingRef> {
    // GC owns all JS backing storage. Observable work stays in the projection.
    return createList<BindingRef>();
}
