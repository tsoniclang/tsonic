import { design } from "../../design.js";
import { type owned } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeList } from "../../types/rows/type-rows.js";
import type { Machine } from "../state/machine.js";
import type { Produced } from "../state/outcome.js";
export class ComputedText {
    readonly text: string;
    readonly types: TypeList;
    constructor(text: string, types: owned<TypeList>) {
        design();
    }
}
export function computedText(
    machine: Machine,
    types: Types,
    result: Produced,
    text: string,
    list: string,
): ComputedText {
    design();
}
