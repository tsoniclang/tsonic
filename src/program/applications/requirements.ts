import { IdList } from "../../base/identity/list.js";
import { InterfaceLayout, Requirement } from "../../core/storage/layout.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { spelling } from "../../names/declarations/declaration.js";
import { Error, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { requirements } from "../projection/deliveries.js";
import type { ProgramRows } from "../rows/program.js";
import { declaredSignature } from "../types/declarations.js";
import type { Demand } from "./demand.js";

export function publishInterface(demand: Demand, headers: Headers, type: TypeId, rows: mut<ProgramRows>): void {
    const owner = headers.types().nominalOwner(type);
    const name = demand.bindings.nameNode(owner);
    const text = spelling(demand.bindings.syntax(), name);
    const members = requirements(demand.bindings, owner);
    let functions = new IdList<Requirement>();
    for (let slot: uint32 = 0; slot < members.count(); slot += 1) {
        const member = members.at(slot);
        const access = headers.receiverAccess(member);
        if (access === null) throw new Error("Missing interface receiver");
        const contract = declaredSignature(headers, demand.promises.signatureOfSlot(type, slot), type, access, rows);
        functions.append(rows.requirements.add(new Requirement(demand.layouts.external(member), contract)));
    }
    const run = rows.pool.run(functions);
    rows.addInterface(new InterfaceLayout(new Origin(name, roleWritten), type, text, demand.layouts.external(owner), run));
}
