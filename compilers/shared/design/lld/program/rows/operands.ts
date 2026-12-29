/** [lld]
 * Owns: the constants that one operation reads
 * Excludes: the slots, which are in `core/bodies/inputs`
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { type Body, type BodyRows } from "../../core/bodies/body.js";
import { type InputSink, type SlotInput } from "../../core/bodies/inputs.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Operation } from "../../core/operations/operation.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import type { ModuleConstantId, ModuleConstantKey } from "../../core/storage/key.js";
import type { mut } from "../../platform/core.js";

export class Operands implements InputSink {
    values: IdList<Constant>;
    globals: IdList<ModuleConstantKey>;

    constructor() {
        design();
    }

    read(this: mut<Operands>, body: Body | BodyRows, operation: Operation): void {
        design();
    }

    input(this: mut<Operands>, _value: SlotInput): void {
        design();
    }
    path(this: mut<Operands>, _id: PlaceId): void {
        design();
    }
    constant(this: mut<Operands>, id: ConstantId, _take: boolean): void {
        design();
    }
    global(this: mut<Operands>, id: ModuleConstantId): void {
        design();
    }
}
