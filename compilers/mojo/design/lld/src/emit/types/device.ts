/** [lld]
 * Owns: ABI conversion of the prepared launch values.
 * Excludes: Finding a source place by following temporary assignments.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { KernelLaunch } from "@program/rows/kernels";
import type { TypeId } from "@types/rows/type-rows";
import { type Type } from "../../tree/type.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function deviceForm(link: mut<Link>, type: TypeId): Id<Type> {
    design();
}

export class Projection implements ImplicitlyCopyable {
    readonly plan: ExpressionId;
    readonly capture: uint32;
    readonly path: uint32 | null;

    constructor(plan: ExpressionId, capture: uint32, path: uint32 | null, inherited: uint32) {
        design();
    }

    part(link: Link, launch: KernelLaunch, index: uint32): Projection {
        design();
    }

    mode(link: Link, launch: KernelLaunch): uint32 {
        design();
    }
}

export function encode(link: mut<Link>, launch: KernelLaunch, at: Projection, value: ExpressionId): ExpressionId {
    design();
}
