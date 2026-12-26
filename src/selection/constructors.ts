import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import { Begin } from "@core/operations/build";
import type { OperationRow } from "@core/operations/operation";
import { isResult, type SlotId } from "@core/storage/slot";
import { is, type uint32 } from "@platform/core";
// A constructor begins the object that it gives.
export function constructed(body: Body): SlotId | null {
    const allOperations = body.rows.operations.count();
    for (let position: uint32 = 0; position < allOperations; position += 1) {
        const operation = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        if (is<Begin>(operation) && isResult(body.rows.slots.at(operation.result))) return operation.result;
    }
    return null;
}
