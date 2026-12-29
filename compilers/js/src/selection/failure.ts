import type { Demand } from "@program/rows/demand";
import { Id } from "@base/identity/id";
import type { ExternalKey } from "@core/storage/key";
import { type borrow, is, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { siteOf } from "@program/rows/program";
import { rolePointerAddress } from "@source/facts";
import type { ExternalId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/control/select";
import { kindVoid } from "@types/domains/domains";
import { codeProvider, codeTask } from "./diagnostic.js";

function selected(program: Program, selection: Selection, external: ExternalId | null): boolean {
    return external === null || (external.position < program.externals() && selection.facts.index.external(external));
}

export function checkDriver(program: Program, selection: Selection): Refusal | null {
    const driver = selection.facts.driver;
    const executor = driver.executor;
    if (executor !== null && executor.position >= program.types.count()) {
        return new Refusal(codeTask, "Invalid executor type", null);
    }
    if (!selected(program, selection, driver.host) || !selected(program, selection, driver.claim)) {
        return new Refusal(codeTask, "Missing selected driver external", null);
    }
    const start = driver.start;
    if (start === null) {
        return null;
    }
    if (start.position >= program.instances() || !selection.facts.index.body(selection.facts.bodies.instance(start))) {
        return new Refusal(codeTask, "Missing selected driver start", null);
    }
    const signature = program.instance(start).signature;
    if (signature.receiver || signature.inputs.count !== 0 || !program.types.kind(signature.result).same(kindVoid)) {
        return new Refusal(codeTask, "Driver start must take no inputs and return void", null);
    }
    return null;
}

export function checkDevice(program: Program, selection: Selection): Refusal | null {
    const demands: borrow<List<Demand>> = selection.facts.demand;
    for (let i: uint32 = 0; i < rowCount(demands); i += 1) {
        const row = rowAt(demands, i);
        const id = row.subject;
        if (row.reason === "External" && is<Id<ExternalKey>>(id)) {
            const external = program.external(id);
            if (rolePointerAddress.same(external.rules.effects.runtime)) {
                return new Refusal(
                    codeProvider,
                    "JavaScript cannot expose a raw native address",
                    siteOf(program, row.origin),
                );
            }
        }
    }
    return null;
}
