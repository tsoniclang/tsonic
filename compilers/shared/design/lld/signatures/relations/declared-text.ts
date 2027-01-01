/** [lld]
 * Data and work: the text of a type before there is a program, for a finding
 * Excludes: identity
 */

import { design } from "../../design.js";
import { type DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type owned, type borrow } from "../../platform/core.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId, TypeRange, Variable } from "../../types/rows/type-rows.js";
import { type TypeSource } from "../../types/relations/type-text.js";
import type { Headers } from "../contracts/completed.js";

export function unnamed(phrase: string, owner: string): string {
    design();
}

export class DeclaredSource implements TypeSource {
    constructor(bindings: Bindings, headers: Headers, reader: owned<string | null>) {
        design();
    }

    types(): borrow<Types> {
        design();
    }

    nameOf(declaration: DeclarationId): string {
        design();
    }

    hidden(declaration: DeclarationId): string | null {
        design();
    }

    nameOfParameter(variable: Variable): string {
        design();
    }
}

export function declaredText(bindings: Bindings, headers: Headers, type: TypeId): string {
    design();
}

/** [lld] Use the predicate name and the closed inputs in declared order for false results. */
export function failedCheck(bindings: Bindings, headers: Headers, target: DeclarationId, inputs: TypeRange): string {
    design();
}

export function settledText(bindings: Bindings, headers: Headers, type: TypeId): string {
    design();
}
