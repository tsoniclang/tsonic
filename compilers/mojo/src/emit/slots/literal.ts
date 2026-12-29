import { Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { Begin } from "@core/operations/build";
import type { OperationId } from "@core/operations/operation";
import type { TypeId } from "@types/rows/type-rows";
import type { Field } from "@core/storage/layout";
import type { Verified } from "@core/bodies/verified";
import { type borrow, is, type uint32 } from "@platform/core";
import { construction } from "@program/reads/construction";
import type { Outline } from "@program/rows/outline";
import { fieldAt } from "../../layout/class.js";
import type { Source } from "../frame/source.js";

// Only constructions identified by the shared read can keep all their fields open until Complete.
export class Literals {
    // One past the position of the field of a write, or of the first field for Begin and Complete. Zero elsewhere.
    private starts: Uint32Vector;
    private order: Uint32Vector;

    constructor(source: Source, outline: Outline) {
        const code: borrow<Verified> = source.code;
        this.starts = zeros(code.body.operationCount());
        this.order = new Uint32Vector(0xffff_ffff);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = code.body.row(id).operation;
            if (!is<Begin>(operation)) {
                continue;
            }
            const object = source.object;
            if (object !== null && operation.result.same(object)) {
                continue;
            }
            const build = construction(source.program, code, outline, id);
            if (build === null) {
                continue;
            }
            const start = this.order.count() + 1;
            this.starts.replace(id.position, start);
            for (let i: uint32 = 0; i < build.count(); i += 1) {
                const store = build.at(i);
                this.starts.replace(store.operation.position, start + i);
                this.order.append(store.field);
            }
            this.starts.replace(build.complete.position, start);
        }
    }

    has(id: OperationId): boolean {
        return this.starts.at(id.position) !== 0;
    }

    // At a write use offset zero. At Complete take the fields of the call in order.
    logical(id: OperationId, offset: uint32): uint32 {
        return this.order.at(this.starts.at(id.position) - 1 + offset);
    }
    field(source: Source, type: TypeId, id: OperationId, offset: uint32): Field {
        return fieldAt(source.program, type, this.logical(id, offset));
    }
}
