import { design } from "../../../design.js";
import type { SlotId } from "@core/storage/slot";
import { MachineTarget } from "@core/operations/machine";
import type { IdList } from "@base/identity/list";
import type { OperationId } from "@core/operations/operation";
import { Write } from "@core/operations/transfer";
import { type mut } from "@platform/core";
import { type Statement } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export class Growth {
    constructor(source: Source) {
        design();
    }

    omitted(id: OperationId): boolean {
        design();
    }

    spread(id: OperationId): SlotId | null {
        design();
    }

    gives(id: OperationId): boolean {
        design();
    }

    choose(this: mut<Growth>, frame: mut<Frame>, id: OperationId): void {
        design();
    }

    supplied(frame: mut<Frame>, id: OperationId, target: MachineTarget): void {
        design();
    }

    install(frame: mut<Frame>, source: Source, id: OperationId, write: Write): IdList<Statement> {
        design();
    }
}
