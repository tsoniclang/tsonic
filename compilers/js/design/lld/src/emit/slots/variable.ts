import { design } from "../../../design.js";
import type { ScopeId } from "@core/storage/marks";
import type { OperationId } from "@core/operations/operation";
import { type mut } from "@platform/core";
import { Frame } from "../frame/frame.js";
import type { Homes } from "./homes.js";
import type { Levels } from "./levels.js";
import { Source } from "../frame/source.js";

export class Declarations {
    constructor(source: Source, levels: Levels, homes: Homes) {
        design();
    }

    before(frame: mut<Frame>, source: Source, operation: OperationId): void {
        design();
    }
    beforeScope(frame: mut<Frame>, source: Source, scope: ScopeId): void {
        design();
    }
}
