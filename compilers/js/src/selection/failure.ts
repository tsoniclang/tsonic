import type { ExternalId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import { kindVoid } from "@types/domains/domains";
import { codeTask } from "./diagnostic.js";

function selected(program: Program, selection: Selection, external: ExternalId | null): boolean {
    return external === null || (external.position < program.externals() && selection.index.external(external));
}

export function checkDriver(program: Program, selection: Selection): Refusal | null {
    const driver = selection.driver;
    const executor = driver.executor;
    if (executor !== null && executor.position >= program.types.count()) {
        return new Refusal(codeTask, "Invalid executor type", null);
    }
    if (
        !selected(program, selection, driver.uncaught) ||
        !selected(program, selection, driver.host) ||
        !selected(program, selection, driver.claim)
    ) {
        return new Refusal(codeTask, "Missing selected driver external", null);
    }
    const start = driver.start;
    if (start === null) {
        return null;
    }
    if (start.position >= program.instances() || !selection.index.body(selection.bodies.instance(start))) {
        return new Refusal(codeTask, "Missing selected driver start", null);
    }
    const signature = program.instance(start).signature;
    if (signature.receiver || signature.inputs.count !== 0 || !program.types.kind(signature.result).same(kindVoid)) {
        return new Refusal(codeTask, "Driver start must take no inputs and return void", null);
    }
    return null;
}
