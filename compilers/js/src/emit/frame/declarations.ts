import { IdList } from "@base/identity/list";
import type { BindingRef } from "@core/bodies/structure";
import { is, type mut } from "@platform/core";
import { ConstructorBody } from "@program/targets/control/bodies";
import { cell } from "../../layout/loans/forms.js";
import { type Expression } from "../../tree/expression.js";
import { Constant, Variable } from "../../tree/statement.js";
import type { Frame } from "./frame.js";
import type { Stored } from "./address.js";
import { type ExpressionId, list } from "./expression.js";
import type { Source } from "./source.js";
import { binding } from "./bindings.js";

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
    const settled = frame.link.tree.settled(name);
    if (local.name === null && !settled) {
        frame.link.tree.declareOnce(name);
    }
    frame.statement(settled ? new Constant(name, input.value) : new Variable(name, input.value));
    const key = frame.homes.key(id);
    const given = input.key;
    if (key !== null && given !== null) {
        const second = frame.homes.keyName(id);
        frame.statement(settled ? new Constant(second, given) : new Variable(second, given));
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

// The object that every way out of a constructor returns. A native constructor returns `this` itself.
export function constructed(frame: Frame, source: Source): ExpressionId | null {
    const form = source.body.form;
    if (!is<ConstructorBody>(form) || source.layout.classes.maker(source.body.signature.result.type) !== null) {
        return null;
    }
    return frame.homes.value(form.receiver);
}
