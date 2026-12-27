import { ArrayBuild, Join, Widen } from "../../../src/core/operations/build.js";
import { BuiltInTarget, Call } from "../../../src/core/operations/call.js";
import { Choose } from "../../../src/core/operations/control.js";
import { Borrow, Copy, Move, Write } from "../../../src/core/operations/transfer.js";
import { Arm } from "../../../src/core/bodies/verified.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Id } from "../../../src/base/identity/id.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { Facts, neverFails, type Verified } from "../../../src/core/bodies/verified.js";
import { is, type borrow, type uint32 } from "../../../src/platform/core.js";
import { nesting, ordered, late, Site } from "../../../src/program/reads/nesting.js";
import { fillPrefixes } from "../../../src/verify/places/prefixes.js";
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

export function ticketPrefixes(failure: boolean): boolean {
    const program = failure ? failingTicketProgram() : ticketProgram();
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let facts = new Facts(neverFails);
    fillPrefixes(code.body, facts);
    return facts.prefix.count() === 14 && facts.prefixes.count() === 0 && facts.sources.count() === 0;
}

function part(code: Verified, id: Id<OperationRow>): string {
    const op = code.body.row(id).operation;
    if (is<ArrayBuild>(op)) return "build";
    if (is<Join>(op)) return "join";
    if (is<Copy>(op)) return "copy";
    if (is<Borrow>(op)) return "borrow";
    if (is<Move>(op)) return "move";
    if (is<Widen>(op)) return "widen";
    if (is<Choose>(op)) return "choose";
    if (is<Write>(op)) return "write";
    if (!is<Call>(op) || !is<BuiltInTarget>(op.target)) return "other";
    return op.target.operation.label;
}

export function constructionTrace(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        if (!is<Write>(code.body.row(id).operation)) continue;
        const steps = code.prefix(id);
        if (steps.count === 0) continue;
        appendText(result, "[");
        for (let j: uint32 = 0; j < steps.count; j += 1) {
            const row = code.prefixRow(code.at(steps, j));
            appendText(result, part(code, row.step));
            if (row.canGive) appendText(result, "+");
            for (let k: uint32 = 0; k < row.sources.count; k += 1) {
                const source = code.source(code.at(row.sources, k));
                if (is<Arm>(source)) appendText(result, source.yes ? ":yes" : ":no");
                else {
                    appendText(result, ":");
                    appendText(result, part(code, source.step));
                }
            }
            appendText(result, " ");
        }
        appendText(result, "]");
    }
    return finishText(result);
}

import type { Slot } from "../../../src/core/storage/slot.js";
import { Possible, Replace } from "../../../src/core/bodies/ways.js";
import { FirstStore, Occupied } from "../../../src/core/bodies/release.js";

// Only source writes to x. A synthetic copy, pending result or temporary is
// independent of the occupancy of the storage under test.
export function stores(program: Program): string {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    let result = createText();
    for (let i: uint32 = 0; i < code.body.rows.operations.count(); i += 1) {
        const id = new Id<OperationRow>(i);
        const op = code.body.row(id).operation;
        if (!is<Write>(op)) continue;
        const root = code.body.place(op.place).root;
        if (!is<Id<Slot>>(root)) continue;
        const name = code.body.slot(root).name;
        if (name === null || name.text === null || name.text !== "x") continue;
        const starts = code.starts(id);
        for (let j: uint32 = 0; j < starts.count; j += 1) {
            const start = code.at(starts, j);
            if (!is<Replace>(code.start(start).site) || !is<Possible>(code.answer(start))) continue;
            const prior = code.replaced(start);
            appendText(result, is<FirstStore>(prior) ? "F" : is<Occupied>(prior) ? "O" : "C");
        }
    }
    return finishText(result);
}
