import type { SlotId } from "@core/storage/slot";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import { concat } from "../../platform/format.js";
import { Binding } from "../../tree/binding.js";
import { ArrayBuild, Assign, Element, type Expression } from "../../tree/expression.js";
import { keywordEmpty } from "../../tree/literal.js";
import { Constant, Evaluate, Variable } from "../../tree/statement.js";
import { type ExpressionId, integer, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "./homes.js";
import { Stored } from "../values/place.js";
import type { Source } from "../frame/source.js";

export function keyName(name: string | null): string | null {
    return name === null ? null : concat(name, "_key");
}

// A constant with an array of one element that holds the value.
export function boxed(frame: mut<Frame>, name: string | null, value: ExpressionId): ExpressionId {
    let items = new IdList<Expression>();
    items.append(value);
    const run = frame.link.tree.expressions.run(items);
    const array = frame.link.tree.expressions.add(new ArrayBuild(run));
    const binding = frame.link.tree.bindings.add(new Binding(name));
    frame.statement(new Constant(binding, array));
    frame.settle(binding);
    return reference(frame.link.tree, binding);
}

// The array in which the slot is kept.
function box(frame: mut<Frame>, slot: SlotId, name: string | null, value: ExpressionId): void {
    const known = boxed(frame, name, value);
    frame.storage.setBox(slot, known);
    const zero = integer(frame.link.tree, 0);
    const home = frame.link.tree.expressions.add(new Element(known, zero));
    frame.storage.place(slot, home);
}

// Makes a value that has a name already the storage of a slot.
export function hold(frame: mut<Frame>, source: Source, slot: SlotId, value: ExpressionId): void {
    if (source.boxed(slot)) {
        box(frame, slot, source.name(slot), value);
    } else {
        frame.storage.place(slot, value);
    }
}

function constant(frame: mut<Frame>, name: string | null, value: ExpressionId): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(name));
    frame.statement(new Constant(binding, value));
    frame.settle(binding);
    return reference(frame.link.tree, binding);
}

export function variable(frame: mut<Frame>, name: string | null, value: ExpressionId | null): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(name));
    frame.statement(new Variable(binding, value));
    return reference(frame.link.tree, binding);
}

// Declares a slot whose first write is not here.
export function declare(frame: mut<Frame>, source: Source, slot: SlotId): void {
    const name = source.name(slot);
    if (source.boxed(slot)) {
        const empty = frame.link.tree.expressions.add(keywordEmpty);
        box(frame, slot, name, empty);
        return;
    }
    const home = variable(frame, name, null);
    frame.storage.place(slot, home);
    if (!source.addressed(slot)) {
        return;
    }
    const key = variable(frame, keyName(name), null);
    frame.storage.setKey(slot, key);
}

// The first write of a slot, where the slot is declared.
function define(frame: mut<Frame>, source: Source, slot: SlotId, value: Stored, only: boolean): void {
    const name = source.name(slot);
    if (source.boxed(slot)) {
        box(frame, slot, name, value.value);
        return;
    }
    if (only && name === null && value.key === null && frame.stable(value.value)) {
        frame.storage.place(slot, value.value);
        return;
    }
    const home = only ? constant(frame, name, value.value) : variable(frame, name, value.value);
    frame.storage.place(slot, home);
    const key = value.key;
    if (key === null) {
        return;
    }
    const second = only ? constant(frame, keyName(name), key) : variable(frame, keyName(name), key);
    frame.storage.setKey(slot, second);
}

export function assign(frame: mut<Frame>, target: ExpressionId, value: ExpressionId): void {
    const row = frame.link.tree.expressions.add(new Assign(target, value));
    frame.statement(new Evaluate(row));
}

// Gives the value of an operation to the slot of its result.
export function give(frame: mut<Frame>, source: Source, homes: Homes, part: SlotId, value: Stored): void {
    const slot = homes.receiver(part);
    const key = value.key;
    if (source.nested(slot) || homes.returned(slot)) {
        frame.push(value.value);
        if (key !== null) {
            frame.push(key);
        }
        return;
    }
    if (!homes.read(slot)) {
        frame.effect(value.value);
        return;
    }
    const home = homes.at(slot);
    // An input has its variable already, and so has a slot after its first write.
    if (home !== null && (home.constant || (home.starts && !frame.storage.has(slot)))) {
        define(frame, source, slot, value, home.constant);
        return;
    }
    const target = frame.storage.home(slot);
    assign(frame, target, value.value);
    if (key === null) {
        return;
    }
    const second = frame.storage.key(slot);
    assign(frame, second, key);
}
