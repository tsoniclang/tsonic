import { design } from "../../../design.js";
import { IdList } from "@base/identity/list";
import { type mut, type uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import { type Method } from "../../tree/item.js";
import { type Statement } from "../../tree/statement.js";
import { type ExpressionId } from "../frame/expression.js";
import type { Link } from "../frame/link.js";

export const nativeCode: uint32 = 4294967295;

/** [lld] Whether the struct of a function input of a native call has a field for the executor. A read loan needs it for the call alone, an owned function also for its end. The loan keeps a pointer to the executor of the caller, an owned function a counted handle of its own. */
export function holdsExecutor(link: Link, type: TypeId, owned: boolean): boolean {
    design();
}

/** [lld] Keep one thin field for each incoming operation. Keep inferred origins independent on its read inputs. Replace a dispatch ref input by its immutable pointer type. Preserve all other parameters and the outcome. The context is an object in a block of its own, so the record has no origin. */
export function nativeRecord(link: mut<Link>, type: TypeId, methods: IdList<Method>): void {
    design();
}

export function nativeReceiver(
    link: mut<Link>,
    type: TypeId,
    object: ExpressionId,
    consume: boolean,
    body: mut<IdList<Statement>>,
): ExpressionId {
    design();
}

export function nativeEnd(
    link: mut<Link>,
    type: TypeId,
    object: ExpressionId,
    loop: ExpressionId | null,
    body: mut<IdList<Statement>>,
): void {
    design();
}
