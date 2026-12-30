import type { Subject } from "../../types/formation/bounds.js";
import type { Types } from "../../types/formation/formation.js";
import { scalarChoices } from "../../types/formation/scalar-choices.js";

export function vectorElements(types: Types, element: Subject): boolean {
    const choices = scalarChoices(types, element);
    return choices !== null && choices.bits !== 0 && choices.numeric();
}
