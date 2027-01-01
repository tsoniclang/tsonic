import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Error, is, move, type owned, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeList, TypeRow } from "../../types/rows/type-rows.js";
import { referenced } from "./describe.js";
import type { Machine } from "../state/machine.js";
import type { Produced } from "../state/outcome.js";
import { ObjectMark, TextValue, type Value } from "../state/value.js";

// The text and the types of the record that `code` takes.
export class ComputedText {
    readonly text: string;
    readonly types: TypeList;

    constructor(text: owned<string>, types: owned<TypeList>) {
        this.text = text;
        this.types = move(types);
    }
}

function fieldOf(machine: Machine, types: Types, result: Produced, name: string): Value {
    const object = result.value.value;
    const position = result.type === null ? null : types.fieldPosition(result.type, name);
    if (position === null || !is<Id<ObjectMark>>(object)) {
        throw new Error("Expected the record of a text");
    }
    const value = machine.memory.read(object, position).value;
    if (value === null) {
        throw new Error("Expected the record of a text");
    }
    return value;
}

// Reads the record out of the memory of the finished computation. Neither the text nor a reference becomes a constant.
export function computedText(
    machine: Machine,
    types: Types,
    result: Produced,
    text: string,
    list: string,
): ComputedText {
    const written = fieldOf(machine, types, result, text);
    const references = fieldOf(machine, types, result, list);
    if (!is<TextValue>(written) || !is<Id<ObjectMark>>(references)) {
        throw new Error("Expected a text and a list of types");
    }
    let found = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < machine.memory.count(references); i += 1) {
        found.append(referenced(machine, machine.memory.read(references, i).value));
    }
    return new ComputedText(written.text, move(found));
}
