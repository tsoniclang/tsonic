import type { TypeContents } from "../../types/type-contents.js";
import type { InstanceId } from "../../../core/storage/key.js";
import { type borrow, type mut } from "../../../platform/core.js";
import { appendText, createText, finishText } from "../../../platform/unicode.js";
import { kindTask } from "../../../types/domains/domains.js";
import type { UseSite } from "../../rows/demand.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Reached } from "./invocations.js";

export class Context {
    readonly program: borrow<Program, program>;
    readonly bodies: borrow<BodyList, bodies>;
    readonly contents: borrow<TypeContents, contents>;

    constructor(program: Program, bodies: BodyList, contents: TypeContents) {
        this.program = program;
        this.bodies = bodies;
        this.contents = contents;
    }
}

// A request to construct the calling executor is cyclic only when the
// selected constructor itself needs that executor. Ordinary recursion
// contributes call edges but does not request construction.
export class Requests {
    reason: string | null;
    site: UseSite | null;
    private started: InstanceId | null;

    constructor() {
        this.reason = null;
        this.site = null;
        this.started = null;
    }

    missing(this: mut<Requests>, slot: string, site: UseSite): void {
        if (this.reason !== null) {
            return;
        }
        this.site = site;
        let message = createText();
        appendText(message, "Missing driver ");
        appendText(message, slot);
        this.reason = finishText(message);
    }

    start(
        this: mut<Requests>,
        program: Program,
        bodies: BodyList,
        executor: Reached,
        site: UseSite,
    ): InstanceId | null {
        const main = program.main;
        if (main === null) {
            return null;
        }
        const running = this.started;
        if (running !== null) {
            if (executor.body(bodies.instance(running))) {
                this.site = site;
                this.reason = "Driver construction cycle";
            }
            return null;
        }
        const result = program.instance(main).signature.result;
        if (!program.types.kind(result).same(kindTask) && !executor.body(bodies.instance(main))) {
            return null;
        }
        const start = program.driverRoots.start;
        if (start === null) {
            this.missing("start", site);
        }
        this.started = start;
        return start;
    }
}
