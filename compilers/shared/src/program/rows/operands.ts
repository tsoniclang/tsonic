import { IdList } from "../../base/identity/list.js";
import { type Body, bodyRows, type BodyRows } from "../../core/bodies/body.js";
import { type InputSink, type SlotInput, visitInputs } from "../../core/bodies/inputs.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Operation } from "../../core/operations/operation.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import type { ModuleConstantId, ModuleConstantKey } from "../../core/storage/key.js";
import type { mut } from "../../platform/core.js";

// The constants that one operation reads. What the blocks inside the operation read is not included.
export class Operands implements InputSink {
    values: IdList<Constant>;
    globals: IdList<ModuleConstantKey>;

    constructor() {
        this.values = new IdList<Constant>();
        this.globals = new IdList<ModuleConstantKey>();
    }

    read(this: mut<Operands>, body: Body | BodyRows, operation: Operation): void {
        this.values.clear();
        this.globals.clear();
        visitInputs(this, bodyRows(body), operation);
    }

    input(this: mut<Operands>, _value: SlotInput): void {}
    path(this: mut<Operands>, _id: PlaceId): void {}
    constant(this: mut<Operands>, id: ConstantId, _take: boolean): void {
        this.values.append(id);
    }
    global(this: mut<Operands>, id: ModuleConstantId): void {
        this.globals.append(id);
    }
}
