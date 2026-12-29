import { design } from "../../../design.js";
import type { Verified } from "@core/bodies/verified";
import type { OperationId } from "@core/operations/operation";

export function directNext(code: Verified, operation: OperationId): OperationId | null {
    design();
}
