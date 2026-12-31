import { BodyStamps } from "../../src/core/bodies/structure.js";
import { proofRows, proofOperation } from "../lowering/proof.tsonic.js";
import { zeros } from "../../src/base/identity/uint32-vector.js";
import { Id } from "../../src/base/identity/id.js";

import { Begin, Quoted } from "../../src/core/operations/build.js";
import { OperationRow } from "../../src/core/operations/operation.js";
import { ScopeMark } from "../../src/core/storage/marks.js";
import { Origin, roleWritten } from "../../src/core/storage/origin.js";
import { Definition } from "../../src/core/storage/signature.js";
import { Slot, temporarySlot } from "../../src/core/storage/slot.js";
import { type borrow, move, type uint32 } from "../../src/platform/core.js";
import { createList, type List } from "../../src/platform/list.js";
import type { SourceComment } from "../../src/program/rows/comments.js";
import { type Program, SourceSite } from "../../src/program/rows/program.js";
import { validateProgram } from "../../src/program/assembly/validation.js";
import { External, Overload } from "../../src/program/rows/boundary.js";
import { ExternalRules, InputRules, type ParameterRule, type PlaceRule } from "../../src/source/external.js";
import type { ModuleKey } from "../../src/source/project.js";
import type { Node } from "../../src/syntax/nodes/node.js";
import { Types } from "../../src/types/formation/formation.js";
import type { Quotation } from "../../src/types/formation/quotations.js";
import { ownedPassing, type TypeRow } from "../../src/types/rows/type-rows.js";
import { validOperands } from "../../src/verify/checks/coverage.js";
import { addRun, ticketCode, ticketRows, ticketSites, TicketTypes } from "./ownership/ticket.tsonic.js";

// Keep the same name and call. Change only the module which supplies the external.
export function externalAllowed(language: boolean): boolean {
    let types = new Types();
    const t = new TicketTypes(types);
    let rows = ticketRows(types, t, null);
    const prior = rows.externals.pop();
    const source = new Definition(prior.origin, language ? new Id<ModuleKey>(1) : prior.module, "ast");
    const inputs = new InputRules(createList<ParameterRule>(), createList<PlaceRule>());
    const rules = new ExternalRules("ast", true, prior.rules.effects, null, move(inputs));
    rows.externals.append(
        new External(
            source,
            new Overload(null, 0, null, zeros(prior.signature.inputs.count + 1)),
            prior.application,
            prior.signature,
            move(rules),
        ),
    );
    let stamps = new BodyStamps();
    addRun(types, t, rows, ticketCode(stamps, t));
    return validateProgram(ticketSites(stamps, move(types), move(rows)));
}

// Both operations have one result and no inputs.
export function publishedOperand(quote: boolean): boolean {
    let rows = proofRows();
    const scope = rows.scopes.add(new ScopeMark());
    const type = new Id<TypeRow>(0);
    const result = rows.slots.add(new Slot(temporarySlot, type, ownedPassing, null, scope));
    const at = new Origin(new Id<Node>(0), roleWritten);
    if (quote) {
        proofOperation(rows, new OperationRow(at, new Quoted(result, type, new Id<Quotation>(0))));
    } else {
        proofOperation(rows, new OperationRow(at, new Begin(result, type)));
    }
    return validOperands(rows);
}

export function valid(program: Program): boolean {
    return validateProgram(program);
}

export function sourceComments(
    program: Program,
    instance: string,
    source: string,
    start: uint32,
    end: uint32,
): borrow<List<SourceComment>, program> {
    return program.comments(new SourceSite(instance, source, start, end));
}
