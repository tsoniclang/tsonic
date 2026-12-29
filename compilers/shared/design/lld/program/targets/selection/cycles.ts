/** [lld]
 * Owns: A construction that needs itself, over the edges of the driver
 * Excludes: Which entries are demanded
 */

import { design } from "../../../design.js";
import type { TypeContents } from "../../types/type-contents.js";
import type { InstanceId } from "../../../core/storage/key.js";
import { type borrow, type mut } from "../../../platform/core.js";
import type { UseSite } from "../../rows/demand.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Reached } from "./invocations.js";

export class Context {
    readonly program: borrow<Program, program>;
    readonly bodies: borrow<BodyList, bodies>;
    readonly contents: borrow<TypeContents, contents>;

    constructor(program: Program, bodies: BodyList, contents: TypeContents) {
        design();
    }
}

export class Requests {
    reason: string | null;
    site: UseSite | null;

    constructor() {
        design();
    }

    missing(this: mut<Requests>, slot: string, site: UseSite): void {
        design();
    }

    start(
        this: mut<Requests>,
        program: Program,
        bodies: BodyList,
        executor: Reached,
        site: UseSite,
    ): InstanceId | null {
        design();
    }
}
