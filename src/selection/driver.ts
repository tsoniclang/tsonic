// Lowering §34.2. Only the entry uses these private routines.
import type { Instance } from "@core/bodies/function";
import { Advance, Await, Background } from "@core/operations/control";
import type { InstanceId } from "@core/storage/key";
import { type borrow, type ImplicitlyCopyable, is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindVoid } from "@types/domains/domains";
import type { TakenNames } from "./taken.js";

export class Driver implements ImplicitlyCopyable {
    readonly main: InstanceId;
    readonly resume: string;
    readonly start: string;

    constructor(main: InstanceId, resume: string, start: string) {
        this.main = main;
        this.resume = resume;
        this.start = start;
    }
}

export function entryDriver(program: Program, names: mut<TakenNames>): Driver | null {
    const main = program.main;
    if (main === null) return null;
    const row: borrow<Instance> = program.instance(main);
    if (!row.form.waits || row.form.yields || row.signature.inputs.count !== 0) return null;
    const result = program.types.argument(row.signature.result, 0);
    if (!program.types.kind(result).same(kindVoid)) return null;
    for (let id = row.code.nextReached(0); id !== null; id = row.code.nextReached(id.position + 1)) {
        const op = row.code.body.row(id).operation;
        if (is<Await | Advance | Background>(op)) return null;
    }
    const resume = names.free(row.module.position, "resume_main");
    const start = names.free(row.module.position, "drive_main");
    return new Driver(main, resume, start);
}
