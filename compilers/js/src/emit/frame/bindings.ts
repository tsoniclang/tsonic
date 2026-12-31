import { scalarAt, sliceUnits, unitLength } from "@platform/strings";
import { appendText, appendScalar, createText, finishText } from "@platform/unicode";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Suggestion } from "@program/targets/selection/suggestions";
import type { BindingRef } from "@core/bodies/structure";
import { type borrow, Error, is, move, type mut, type uint32 } from "@platform/core";
import { createList, type List, rowAt, rowCount } from "@platform/list";
import { type Binding, ConstructorBody, type SelectedBody } from "@program/targets/control/bodies";
import { cell, direct } from "../../layout/loans/forms.js";
import { replaceable } from "../../layout/model/shape.js";
import { Binding as Native } from "../../tree/binding.js";
import { Element, type Expression } from "../../tree/expression.js";
import { keywordThis } from "../../tree/literal.js";
import { type ExpressionId, integer, reference } from "./expression.js";
import type { Link } from "./link.js";
import type { Source } from "./source.js";

export function binding(body: SelectedBody, id: BindingRef): borrow<Binding, body> {
    return body.binding(id);
}

function spelling(names: Suggestion, choice: uint32): string {
    const exact = names.authored(choice);
    if (exact !== null) {
        return exact;
    }
    const words = names.words(choice);
    let text = createText();
    for (let i: uint32 = 0; i < rowCount(words); i += 1) {
        const word = rowAt(words, i);
        const first = scalarAt(word, 0);
        if (i !== 0 && first !== null && first >= 97 && first <= 122) {
            appendScalar(text, first - 32);
            appendText(text, sliceUnits(word, 1, unitLength(word)) ?? "");
        } else {
            appendText(text, word);
        }
    }
    return finishText(text);
}

export function fromOrigin(link: mut<Link>, authored: string | null, names: Suggestion): Native {
    if (authored !== null) {
        let local = new Native(authored, null);
        local.routine = link.tree.routine;
        return local;
    }
    let result = new Native(spelling(names, 0), names.authored(0) === null ? 1 : 2);
    if (names.count() > 1) {
        let choices = new IdList<string>();
        for (let i: uint32 = 1; i < names.count(); i += 1) {
            choices.append(link.tree.spellings.add(spelling(names, i)));
        }
        result.alternatives = link.tree.spellings.run(choices);
    }
    return result;
}

function allocate(link: mut<Link>, binding: Native, fixed: boolean): Id<Native> {
    const id = link.tree.bindings.add(binding);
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

// A loan that comes in or that has no name of the author keeps its first value. So does the object of a constructor.
function settledInputs(source: Source, direct: Uint32Vector): Uint32Vector {
    const body: borrow<SelectedBody> = source.body;
    let result = zeros(rowCount(body.bindings));
    for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
        const row = rowAt(body.bindings, i);
        if (row.name === null && !row.mode.owned()) {
            result.replace(i, 1);
        }
    }
    const receiver = body.signature.receiver;
    const count = rowCount(body.signature.parameters);
    for (let i: uint32 = 0; i <= count; i += 1) {
        const input = i === count ? receiver : rowAt(body.signature.parameters, i);
        if (input === null) {
            break;
        }
        const row = rowAt(body.bindings, input.position);
        // A store into a loan with a key goes to its place, not to the names of the base and the key.
        const placed = direct.at(input.position) === 0 && replaceable(source.program.types, row.type, row.mode.local());
        if (!row.mode.owned() && (placed || !row.storage.replacesInput)) {
            result.replace(input.position, 1);
        }
    }
    const form = body.form;
    if (is<ConstructorBody>(form)) {
        result.replace(form.receiver.position, 1);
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
    // One for a local without a name of the author and without a cell.
    private readonly free: Uint32Vector;
    // What stands for such a local: its base, its key and its value, each one more than the position.
    private aliasBases: Uint32Vector;
    private aliasKeys: Uint32Vector;
    private aliasValues: Uint32Vector;

    constructor(link: mut<Link>, source: Source) {
        const body: borrow<SelectedBody> = source.body;
        const form = body.form;
        const slots = captures(source);
        const inputs = directInputs(source);
        const settled = settledInputs(source, inputs);
        let values = new IdList<Expression>();
        let bases = new IdList<Expression>();
        let keys = zeros(rowCount(body.bindings));
        let names = zeros(rowCount(body.bindings));
        let keyNames = zeros(rowCount(body.bindings));
        let free = zeros(rowCount(body.bindings));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            const captured = slots.at(i);
            const keyed = inputs.at(i) === 0 && replaceable(source.program.types, row.type, row.mode.local());
            const boxed = cell(source.program.types, row);
            const fixed = !row.mutable || settled.at(i) !== 0;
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
                const native = fromOrigin(link, row.name, row.names);
                const name = allocate(link, native, boxed || fixed);
                names.replace(i, name.position + 1);
                if (row.name === null && !boxed) {
                    free.replace(i, 1);
                }
                base = reference(link.tree, name);
                if (keyed) {
                    const keyName = allocate(link, new Native("key", 1), fixed);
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
        this.free = move(free);
        this.aliasBases = zeros(rowCount(body.bindings));
        this.aliasKeys = zeros(rowCount(body.bindings));
        this.aliasValues = zeros(rowCount(body.bindings));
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

    unnamed(id: BindingRef): boolean {
        return this.free.at(this.index(id)) !== 0;
    }

    // Values that can be repeated stand for a local, so it needs no declaration.
    alias(this: mut<Homes>, id: BindingRef, base: ExpressionId, key: ExpressionId | null, value: ExpressionId): void {
        const index = this.index(id);
        this.aliasBases.replace(index, base.position + 1);
        this.aliasKeys.replace(index, key === null ? 0 : key.position + 1);
        this.aliasValues.replace(index, value.position + 1);
    }

    // The local has its own declaration again.
    restore(this: mut<Homes>, id: BindingRef): void {
        const index = this.index(id);
        this.aliasBases.replace(index, 0);
    }

    value(id: BindingRef): ExpressionId {
        const index = this.index(id);
        return this.aliasBases.at(index) === 0
            ? this.values.at(index)
            : new Id<Expression>(this.aliasValues.at(index) - 1);
    }

    key(id: BindingRef): ExpressionId | null {
        const index = this.index(id);
        const key = this.aliasBases.at(index) === 0 ? this.keys.at(index) : this.aliasKeys.at(index);
        return key === 0 ? null : new Id<Expression>(key - 1);
    }

    base(id: BindingRef): ExpressionId {
        const index = this.index(id);
        const alias = this.aliasBases.at(index);
        return alias === 0 ? this.bases.at(index) : new Id<Expression>(alias - 1);
    }
}

export function retained(): List<BindingRef> {
    // GC owns all JS backing storage. Observable work stays in the projection.
    return createList<BindingRef>();
}
