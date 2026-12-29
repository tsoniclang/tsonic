/** [lld]
 * Owns: Member shapes of collections, texts and maps, patterns, matches, unknown values, positions, resources and type
 *   names
 * Excludes: Checking inputs
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import { type BuiltIn } from "../../types/builtins/operations.js";
import type { TypeId } from "../../types/rows/type-rows.js";

class Shape implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Shape): boolean {
        design();
    }
}

export type { Shape };

export const shapeNothing = new Shape("nothing");
export const shapeInside = new Shape("inside");
export const shapeCount = new Shape("count");
export const shapeCode8 = new Shape("code8");
export const shapeCode16 = new Shape("code16");
export const shapeText = new Shape("text");
export const shapeSlice = new Shape("slice");

export class Result implements ImplicitlyCopyable {
    readonly shape: Shape;
    readonly absent: boolean;

    constructor(shape: Shape, absent: boolean) {
        this.shape = shape;
        this.absent = absent;
    }
}
class Takes implements ImplicitlyCopyable {
    readonly required: uint32;
    readonly first: Shape | null;
    readonly second: Shape | null;

    constructor(required: uint32, first: Shape | null, second: Shape | null) {
        this.required = required;
        this.first = first;
        this.second = second;
    }
}

export class Form implements ImplicitlyCopyable {
    readonly operation: BuiltIn;

    constructor(operation: BuiltIn, takes: Takes) {
        design();
    }

    expects(written: uint32): uint32 {
        design();
    }

    input(position: uint32): Shape | null {
        design();
    }
}

export class Offer implements ImplicitlyCopyable {
    readonly form: Form;
    readonly property: boolean;
    readonly result: Result;

    constructor(form: Form, property: boolean, result: Result) {
        design();
    }
}
function property(operation: BuiltIn, result: Result): Offer {
    design();
}

export function offered(types: Types, type: TypeId, name: string): Offer | null {
    design();
}

export function needsList(types: Types, type: TypeId, name: string): boolean {
    design();
}
