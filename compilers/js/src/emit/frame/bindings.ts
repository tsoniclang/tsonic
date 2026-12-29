import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { type BindingRef } from "@core/bodies/structure";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import { type Binding, ConstructorBody, type SelectedBody } from "@program/targets/control/bodies";
import { cell, direct } from "../../layout/loans/forms.js";
import { replaceable } from "../../layout/model/shape.js";
import { Binding as Native } from "../../tree/binding.js";
import { Element, type Expression } from "../../tree/expression.js";
import { Constant, Variable } from "../../tree/statement.js";
import type { Frame } from "./frame.js";
import type { Stored } from "../values/place.js";
import { keywordThis } from "../../tree/literal.js";
import { type ExpressionId, integer, reference, list } from "./expression.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

function allocate(link: mut<Link>, wanted: string | null, fixed: boolean): Id<Native> {
    const id = link.tree.bindings.add(new Native(wanted));
    if (fixed) {
        link.tree.settle(id);
    }
    return id;
}

// Captures are in signature order. Binding positions need not be contiguous.
function captures(source: Source): Uint32Vector {
    const inputs: borrow<List<BindingRef>> = source.body.signature.captures;
    let positions = zeros(rowCount(source.body.bindings));
    for (let i: uint32 = 0; i < rowCount(inputs); i += 1) {
        positions.replace(rowAt(inputs, i).position, i + 1);
    }
    return move(positions);
}

function directInputs(source: Source): Uint32Vector {
    const body: borrow<SelectedBody> = source.body;
    let result = zeros(rowCount(body.bindings));
    const receiver = body.signature.receiver;
    if (receiver !== null && direct(source.layout.shapes, source.layout.selection, body, receiver)) {
        result.replace(receiver.position, 1);
    }
    for (let i: uint32 = 0; i < rowCount(body.signature.parameters); i += 1) {
        const input = rowAt(body.signature.parameters, i);
        if (direct(source.layout.shapes, source.layout.selection, body, input)) {
            result.replace(input.position, 1);
        }
    }
    return move(result);
}

export class Homes {
    private readonly owner: uint32;
    private readonly values: IdList<Expression>;
    private readonly bases: IdList<Expression>;
    private readonly keys: Uint32Vector;
    private readonly names: Uint32Vector;
    private readonly keyNames: Uint32Vector;

    constructor(link: mut<Link>, source: Source) {
        const body: borrow<SelectedBody> = source.body;
        const form = body.form;
        const slots = captures(source);
        const inputs = directInputs(source);
        let values = new IdList<Expression>();
        let bases = new IdList<Expression>();
        let keys = zeros(rowCount(body.bindings));
        let names = zeros(rowCount(body.bindings));
        let keyNames = zeros(rowCount(body.bindings));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            const captured = slots.at(i);
            const keyed = inputs.at(i) === 0 && replaceable(source.program.types, row.type, row.mode.local());
            const boxed = cell(source.program.types, row);
            let base: ExpressionId;
            let key: ExpressionId | null = null;
            if (captured !== 0) {
                const creation = link.creation();
                if (creation === null) {
                    throw new Error("Missing lexical creation");
                }
                const coordinate = rowAt(creation.captures, captured - 1);
                base = coordinate.value;
                key = coordinate.key;
            } else if (
                (is<ConstructorBody>(form) &&
                    !boxed &&
                    form.receiver.position === i &&
                    source.layout.classes.maker(row.type) !== null) ||
                (source.layout.classes.method(body.number) &&
                    body.signature.receiver !== null &&
                    body.signature.receiver.position === i)
            ) {
                base = link.tree.addExpression(keywordThis);
            } else {
                const name = allocate(link, row.name, boxed || !row.mutable);
                names.replace(i, name.position + 1);
                base = reference(link.tree, name);
                if (keyed) {
                    const keyName = allocate(link, "key", !row.mutable);
                    keyNames.replace(i, keyName.position + 1);
                    key = reference(link.tree, keyName);
                }
            }
            if (boxed) {
                key = integer(link.tree, 0);
            }
            bases.append(base);
            if (key !== null) {
                keys.replace(i, key.position + 1);
                values.append(link.tree.addExpression(new Element(base, key)));
            } else {
                values.append(base);
            }
        }
        this.owner = body.owner.serial;
        this.values = move(values);
        this.bases = move(bases);
        this.keys = move(keys);
        this.names = move(names);
        this.keyNames = move(keyNames);
    }

    private index(id: BindingRef): uint32 {
        if (id.owner.serial !== this.owner) {
            throw new Error("Binding belongs to a different native routine");
        }
        return id.position;
    }

    name(id: BindingRef): Id<Native> {
        const name = this.names.at(this.index(id));
        if (name === 0) {
            throw new Error("Binding has no local declaration");
        }
        return new Id<Native>(name - 1);
    }

    keyName(id: BindingRef): Id<Native> {
        const name = this.keyNames.at(this.index(id));
        if (name === 0) {
            throw new Error("Binding has no declared key");
        }
        return new Id<Native>(name - 1);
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

export function declare(frame: mut<Frame>, source: Source, id: BindingRef, input: Stored | null): void {
    // A staged construct can be acquired directly into its operand's save.
    if (input !== null && input.key === null && input.value.position === frame.homes.value(id).position) {
        return;
    }
    const local = binding(source.body, id);
    const name = frame.homes.name(id);
    if (cell(source.program.types, local)) {
        let items = new IdList<Expression>();
        if (input !== null) {
            items.append(input.value);
        }
        const box = list(frame.link.tree, items);
        frame.statement(new Constant(name, box));
        return;
    }
    if (input === null) {
        frame.statement(new Variable(name, null));
        return;
    }
    frame.statement(local.mutable ? new Variable(name, input.value) : new Constant(name, input.value));
    const key = frame.homes.key(id);
    const given = input.key;
    if (key !== null && given !== null) {
        const second = frame.homes.keyName(id);
        frame.statement(local.mutable ? new Variable(second, given) : new Constant(second, given));
    }
}

export function storeSlot(
    frame: mut<Frame>,
    source: Source,
    id: BindingRef,
    input: Stored,
    throughExit: boolean,
): void {
    let value = input.value;
    if (cell(source.program.types, source.body.binding(id))) {
        let items = new IdList<Expression>();
        items.append(value);
        value = list(frame.link.tree, items);
    }
    const binding = frame.homes.name(id);
    frame.setSlot(binding, value, throughExit);
    const key = input.key;
    if (key !== null) {
        const companion = frame.homes.keyName(id);
        frame.setSlot(companion, key, throughExit);
    }
}
