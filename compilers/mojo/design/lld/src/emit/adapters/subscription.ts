/** [lld]
 * Owns: Typed requests to a subscription provider, using the selected executor.
 * Excludes: Choosing a callback from a body walk.
 */

import { design } from "../../../design.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export function inputType(link: Link, install: InstanceId, position: uint32): TypeId {
    design();
}

export function supplied(
    link: mut<Link>,
    type: TypeId,
    cell: ExpressionId,
    call: ExpressionId,
    end: ExpressionId | null,
): ExpressionId {
    design();
}

export function retire(link: mut<Link>, name: Id<Binding>, stop: TypeId): ExpressionId {
    design();
}

export function subscribe(
    link: mut<Link>,
    id: ExternalId,
    loop: ExpressionId | null,
    given: IdList<Expression>,
): ExpressionId {
    design();
}
