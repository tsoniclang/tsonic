import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { kindInt32, kindString } from "../../../src/types/domains/domains.js";
import { IdList } from "../../../src/base/identity/list.js";

import { Block } from "../../../src/core/storage/block.js";
import { rootScope } from "../../../src/core/storage/marks.js";
import { Run, type BodyPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import { Slot, temporarySlot } from "../../../src/core/storage/slot.js";
import { matchesConversion } from "../../../src/program/assembly/validation.js";
import { ownedPassing, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";
import { Id } from "../../../src/base/identity/id.js";
import { Widen } from "../../../src/core/operations/build.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import type { InstanceKey } from "../../../src/core/storage/key.js";
import { type borrow, is, move, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import type { Program } from "../../../src/program/rows/program.js";
import { textOfType } from "../../../src/program/types/type-text.js";
import { Conversion, ConversionDetails, Facts, neverFails, Verified } from "../../../src/core/bodies/verified.js";

export function conversions(program: Program): List<string> {
    let result = createList<string>();
    for (let i: uint32 = 0; i < program.instances(); i += 1) {
        const code: borrow<Verified> = program.instance(new Id<InstanceKey>(i)).code;
        for (let j: uint32 = 0; j < code.body.operationCount(); j += 1) {
            const id = new Id<OperationRow>(j);
            if (!is<Widen>(code.body.row(id).operation)) {
                continue;
            }
            const row = code.conversion(id);
            let text = createText();
            appendText(text, textOfType(program, row.from));
            appendText(text, " -> ");
            appendText(text, textOfType(program, row.to));
            appendText(text, " [");
            for (let k: uint32 = 0; k < row.possible.count; k += 1) {
                if (k > 0) {
                    appendText(text, ",");
                }
                appendText(text, textOfType(program, code.at(row.possible, k)));
            }
            appendText(text, "] ");
            const payload = row.payload;
            appendText(text, payload === null ? "-" : textOfType(program, payload));
            appendText(text, row.absent ? " nullable" : " present");
            appendText(text, row.access.owned() ? " own" : row.access.mutable() ? " change" : " read");
            appendRow(result, finishText(move(text)));
        }
    }
    return move(result);
}

// Keep the source and output of the same conversion. Change one piece of its proof.
export function acceptsConversion(program: Program, change: string): boolean {
    const code: borrow<Verified> = program.instance(program.entry(0).instance).code;
    for (let i: uint32 = 0; i < code.body.operationCount(); i += 1) {
        const site = code.body.row(new Id<OperationRow>(i));
        const op = site.operation;
        if (!is<Widen>(op)) {
            continue;
        }
        const text = program.types.existingPrimitive(kindString);
        const number = program.types.existingPrimitive(kindInt32);
        const first = program.types.alternative(op.from, 0);
        const second = program.types.alternative(op.from, 1);
        let rows = proofRows();
        const input = rows.slots.add(new Slot(temporarySlot, op.from, ownedPassing, null, rootScope()));
        const result = rows.slots.add(new Slot(temporarySlot, op.to, ownedPassing, null, rootScope()));
        const step = new Widen(result, op.from, op.to, input);
        const id = proofOperation(rows, new OperationRow(site.origin, step));
        const empty = new Run<Slot, BodyPool>(0, 0);
        const body = proofBody(move(rows), empty, empty, null, new Block(0, 1));
        let facts = new Facts(neverFails);
        let arms = new IdList<TypeRow>();
        if (change === "extra") {
            arms.append(number);
        }
        arms.append(change === "swapped" ? second : first);
        if (change !== "omitted") {
            arms.append(change === "duplicate" || change === "swapped" ? first : second);
        }
        const run = facts.pool.run(arms);
        const possible = change === "range" ? new Run<TypeRow, VerifiedPool>(1, run.count) : run;
        const access = change === "access" ? readPassing : ownedPassing;
        const details = new ConversionDetails(change === "payload" ? number : text, change !== "absent", access);
        const row = new Conversion(
            change === "from" ? text : op.from,
            change === "to" ? text : op.to,
            possible,
            details,
        );
        const proof = facts.conversions.add(row);
        facts.conversion.append(change === "missing" ? null : proof);
        return matchesConversion(program, new Verified(move(body), move(facts)), id, step);
    }
    return false;
}
