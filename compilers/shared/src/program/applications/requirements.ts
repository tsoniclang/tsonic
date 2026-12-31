import { IdList } from "../../base/identity/list.js";
import { InstanceKey } from "../../core/storage/key.js";
import { InterfaceLayout, Requirement } from "../../core/storage/layout.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import { spelling } from "../../names/declarations/declaration.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type borrow, type mut, type uint32 } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { Span } from "../../source/span.js";
import { Selected } from "../../typing/rows/targets.js";
import { appliedHeader } from "../projection/applications.js";
import { noArguments, type TypeId } from "../../types/rows/type-rows.js";
import { requirements } from "../projection/deliveries.js";
import type { ProgramRows } from "../rows/program.js";
import { declaredSignature } from "../types/declarations.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Promises } from "../loans/promises.js";
import { externalId, type Layouts } from "../types/layouts.js";

// Interface slots have the same contracts in signatures and in exported aliases.
export class InterfaceUse {
    private readonly bindings: borrow<Bindings, bindings>;
    private readonly site: Span;
    private readonly type: TypeId;

    constructor(bindings: Bindings, site: Span, type: TypeId) {
        this.bindings = bindings;
        this.site = site;
        this.type = type;
    }

    // What a call through each position of an interface promises.
    members(
        headers: mut<Headers>,
        layouts: mut<Layouts>,
        promises: mut<Promises>,
        published: ProgramRows | null,
        reports: mut<Reports>,
    ): boolean {
        const site = this.site;
        const type = this.type;
        const members = requirements(this.bindings, headers.types().nominalOwner(type));
        for (let slot: uint32 = 0; slot < members.count(); slot += 1) {
            const member = members.at(slot);
            const applied = appliedHeader(
                this.bindings,
                headers,
                new InstanceKey(member, type, noArguments, null),
                site,
                reports,
            );
            if (applied === null) {
                return false;
            }
            layouts.signature(headers, applied.signature);
            if (!layouts.components(headers, site, published, reports)) {
                return false;
            }
            const header = headers.resultContract(applied, null, site, reports);
            if (header === null) {
                return false;
            }
            const target = new Selected(member, type, noArguments, header, null);
            if (!promises.slot(this.bindings, headers, target, slot, reports)) {
                return false;
            }
        }
        return true;
    }
}

export function publishInterface(
    bindings: Bindings,
    promises: Promises,
    headers: Headers,
    type: TypeId,
    rows: mut<ProgramRows>,
): void {
    const owner = headers.types().nominalOwner(type);
    const name = bindings.nameNode(owner);
    const text = spelling(bindings.syntax(), name);
    const members = requirements(bindings, owner);
    let functions = new IdList<Requirement>();
    for (let slot: uint32 = 0; slot < members.count(); slot += 1) {
        const member = members.at(slot);
        const access = headers.receiverAccess(member);
        if (access === null) {
            throw new Error("Missing interface receiver");
        }
        const contract = declaredSignature(headers, promises.signatureOfSlot(type, slot), type, access, rows);
        functions.append(
            rows.requirements.add(
                new Requirement(
                    spelling(bindings.syntax(), bindings.nameNode(member)),
                    externalId(bindings, member),
                    contract,
                ),
            ),
        );
    }
    const run = rows.pool.run(functions);
    rows.addInterface(new InterfaceLayout(new Origin(name, roleWritten), type, text, externalId(bindings, owner), run));
}
