import { Id } from "../../../src/base/identity/id.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { type borrow } from "../../../src/platform/core.js";
import { nesting, ordered, late, Site } from "../../../src/program/reads/nesting.js";
import { ticketProgram } from "../../program/ownership/ticket.tsonic.js";
import { failingTicketProgram } from "../../program/ownership/ending.tsonic.js";

export function placedTicket(failure: boolean, delayed: boolean): boolean {
    const program = failure ? failingTicketProgram() : ticketProgram();
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    const choices = nesting(code, delayed ? late : ordered);
    const guard = choices.at(new Site(new Id<OperationRow>(5), 0));
    if (guard === null || guard.producer.position !== 4 || !guard.here || guard.original !== null) return false;
    const awaitInput = choices.at(new Site(new Id<OperationRow>(11), 0));
    return (awaitInput === null || !awaitInput.here) && !choices.spares(new Id<OperationRow>(10))
        && choices.at(new Site(new Id<OperationRow>(5), 1)) === null;
}
