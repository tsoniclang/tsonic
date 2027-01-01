/** [lld]
 * Data and work: the text of a whole type for people, also of an open one; it asks for the names of declarations
 * Write an abstract application with its constructor parameter and every argument in order.
 * Excludes: identity
 * For an applied constructor template, render the normalized type as a whole, including holes.
 * A forwarding alias has the same text as its target. Use the declaration name for a constructor
 * without an applied template. Render the normalized condition and selected application. Escape exact
 * text and char values reversibly before display truncation. A displayed type or truncated diagnostic
 * is never an identity key.
 * Show a refinement with its base, declared function name, each value
 * position as _ and its fixed inputs in order. Use the same argument
 * spelling in a failed check with the actual value in every such position.
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import { type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Types } from "../formation/formation.js";
import { type TypeId, type Variable } from "../rows/type-rows.js";

export const longestText: uint32 = 64;

export interface TypeSource {
    types(): borrow<Types, this>;
    nameOf(declaration: DeclarationId): string;
    nameOfParameter(variable: Variable): string;
}

export class TypeWriter<S extends TypeSource> {
    constructor(longest: uint32, settled: boolean) {
        design();
    }

    text(this: mut<TypeWriter<S>>, text: string): void {
        design();
    }

    result(this: mut<TypeWriter<S>>): string {
        design();
    }

    type(this: mut<TypeWriter<S>>, source: S, type: TypeId): void {
        design();
    }
}

export function writtenType<S extends TypeSource>(source: S, type: TypeId): string {
    design();
}

export function settledType<S extends TypeSource>(source: S, type: TypeId): string {
    design();
}
