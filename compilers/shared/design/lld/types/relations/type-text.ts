/** [lld]
 * Data and work: the text of a whole type for people, also of an open one; it asks for the names of declarations
 * Write an abstract application with its constructor parameter and every argument in order.
 * Excludes: identity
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

    result(): string {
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
