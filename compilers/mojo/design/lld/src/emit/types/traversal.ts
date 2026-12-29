/** [lld]
 * Owns: The native producer interface and request entry.
 * Excludes: Scanning consumers, emitting a second producer body or guessing a unique maker.
 */

import { design } from "../../../design.js";
import type { Link } from "../frame/link.js";
import type { mut, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Method } from "../../tree/item.js";
import type { Routine } from "../../tree/routine.js";
import type { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import type { Parameter, Type } from "../../tree/type.js";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] Name a stored input in declaration order. */
export function inputField(position: uint32): string {
    design();
}

/** [lld] Use the existing producer step. Provide request and early close with the selected input, item and owner conventions. */
export function traversal(body: SelectedBody, step: Routine): Method {
    design();
}

/** [lld] Native callback input and stop result of one traversal. */
export class Consumer {
    readonly generic: Parameter;
    readonly loop: ExpressionId;
    readonly binding: Id<Binding>;
    readonly visit: ExpressionId;
    readonly stopped: ExpressionId;

    constructor(link: mut<Link>, parameters: mut<IdList<Parameter>>, item: Id<Type>, loan: boolean) {
        design();
    }

    arguments(first: ExpressionId): IdList<Expression> {
        design();
    }

    routine(link: mut<Link>, inputs: IdList<Parameter>, block: Block): Routine {
        design();
    }
}
