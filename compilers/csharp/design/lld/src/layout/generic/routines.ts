/** [lld]
 * The C# side of each written body: its number, its name and how it takes the executor. Which applications
 * share a body comes from shared, and the body comes from WrittenDefinitions, for functions and arrows alike.
 * All applications need the executor: first input. Only some: last input with a default. None: no input.
 */
import { design } from "../../design.js";
import type { BodyId } from "@core/storage/key";
import type { borrow } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Requirements } from "@program/targets/needs/carry";
import type { WrittenDefinition, WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";

export class Routines {
    constructor(program: Program, selected: Selection, requirements: Requirements, written: WrittenDefinitions) {
        design();
    }
    /** [lld] The body that is written for this application. */
    first(id: BodyId): BodyId {
        design();
    }
    body(id: BodyId): borrow<WrittenDefinition, this> {
        design();
    }
    open(id: BodyId): boolean {
        design();
    }
    needsExecutor(id: BodyId): boolean {
        design();
    }
    optionalExecutor(id: BodyId): boolean {
        design();
    }
    /** [lld] Distinguishes the bodies of a definition that is separate. Empty for the first. */
    suffix(id: BodyId): string {
        design();
    }
}
