// Lowering §34.2. Only the entry uses these private routines.
import type { Instance } from "@core/bodies/function";
import { Advance, Await, Background } from "@core/operations/control";
import { Id } from "@base/identity/id";
import type { Slot } from "@core/storage/slot";
import type { InstanceId } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindVoid } from "@types/domains/domains";
import type { TakenNames } from "./taken.js";

export class Driver implements ImplicitlyCopyable {
    readonly main: InstanceId;
    readonly resume: string;
    readonly start: string;
    readonly waiting: boolean;

    constructor(main: InstanceId, resume: string, start: string, waiting: boolean) {
        this.main = main;
        this.resume = resume;
        this.start = start;
        this.waiting = waiting;
    }
}

export function entryDriver(program: Program, names: mut<TakenNames>, subscriptions: boolean): Driver | null {
    const main = program.main;
    if (main === null) return null;
    const row: borrow<Instance> = program.instance(main);
    if (!row.form.waits || row.form.yields || row.signature.inputs.count !== 0) return null;
    const result = program.types.argument(row.signature.result, 0);
    if (!program.types.kind(result).same(kindVoid)) return null;
    let waiting = false;
    for (let id = row.code.nextReached(0); id !== null; id = row.code.nextReached(id.position + 1)) {
        const op = row.code.body.row(id).operation;
        if (is<Advance | Background>(op)) return null;
        if (is<Await>(op)) {
            const task = op.task;
            if (!subscriptions || !is<Id<Slot>>(task) || !row.code.body.slot(task).type.same(row.signature.result)) return null;
            waiting = true;
        }
    }
    const resume = names.free(row.module.position, "resume_main");
    const start = names.free(row.module.position, "drive_main");
    return new Driver(main, resume, start, waiting);
}
