import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import type { ExternalId, InstanceId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import type { Expression } from "../../tree/expression.js";

export function converted(link: mut<Link>, conversion: uint32, value: ExpressionId, type: TypeId): ExpressionId {
    design();
}

export function nativeCallee(link: mut<Link>, id: ExternalId, object: ExpressionId | null): ExpressionId {
    design();
}

/** [lld] Keep the receiver call and its evaluated inputs. Forward the selected worker entry only for a bounded receiver transfer. Resolve a callback wrapper in the defining module of its selected input type. */
export function foreignCall(
    link: mut<Link>,
    caller: ExpressionId | null,
    id: ExternalId,
    given: IdList<Expression>,
    scopedWorker: InstanceId | null,
): ExpressionId {
    design();
}
