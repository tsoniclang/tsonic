import { move, type uint32 } from "@platform/core";
import type { Program, SourceSite } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Outcomes } from "@program/targets/control/events";
import { kindCallable, kindTask } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../layout/layout.js";
import { concat } from "../platform/format.js";
import { codeTask, codeThen } from "./diagnostic.js";

// A class method is a separate function. Only a property on the result participates in promise resolution.
export function thenable(program: Program, layout: Layout, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (program.types.kind(arm).same(kindTask)) {
            return true;
        }
        const fields = program.fieldsOf(arm);
        if (fields === null) {
            continue;
        }
        for (let j: uint32 = 0; j < fields.count; j += 1) {
            const field = program.field(program.at(fields, j));
            if (field.name !== "then") {
                continue;
            }
            for (let k: uint32 = 0; k < program.types.memberCount(field.type); k += 1) {
                if (program.types.kind(program.types.member(field.type, k)).same(kindCallable)) {
                    return true;
                }
            }
        }
    }
    return false;
}

export function checkAsync(program: Program, layout: Layout, body: SelectedBody): Refusal | null {
    const lost = body.taskLoss;
    if (lost === null) {
        return null;
    }
    const name = lost.field;
    const message =
        name === null
            ? "Await this task, hand it on, or call it as a statement to run it in the background."
            : concat(
                  concat("To keep an optional task, make field '", name),
                  "' nullable, move the task out and restore null before awaiting it.",
              );
    let refusal = new Refusal(codeTask, message, lost.site);
    refusal.related = lost.related;
    return move(refusal);
}

export function checkDelivery(program: Program, layout: Layout, answer: Outcomes, site: SourceSite): Refusal | null {
    const type = answer.delivered;
    if (type === null || !thenable(program, layout, type)) {
        return null;
    }
    return new Refusal(
        codeThen,
        "Promise resolution would unwrap this value. Put it in a record before returning or yielding it.",
        site,
    );
}
