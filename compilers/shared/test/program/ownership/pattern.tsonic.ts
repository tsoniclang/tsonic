import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { appendNumber } from "../../../src/base/text/digits.js";
import { appendText, createText, finishText } from "../../../src/platform/unicode.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Body } from "../../../src/core/bodies/body.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { NamedElement, OtherElements, Unpack, UnpackList } from "../../../src/core/operations/parts.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { Run, type BodyPool } from "../../../src/core/storage/run.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { move, type uint32 } from "../../../src/platform/core.js";
import { pattern } from "../../../src/program/reads/pattern.js";
import type { Node } from "../../../src/syntax/nodes/node.js";

function example(named: boolean, tail: boolean, skipped: boolean): Body {
    let rows = proofRows();
    let names = new IdList<NamedElement>();
    if (named) {
        names.append(rows.elements.add(new NamedElement(0, new Id<Slot>(2))));
        names.append(rows.elements.add(new NamedElement(2, new Id<Slot>(3))));
    }
    const others = new OtherElements(skipped ? new Id<Slot>(4) : null, tail ? new Id<Slot>(5) : null);
    const list = new UnpackList(new Id<Slot>(0), new Id<Slot>(1), named ? 3 : 0, rows.pool.run(names), others);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const empty = new Run<Slot, BodyPool>(0, 0);
    let code = new IdList<OperationRow>();
    code.append(proofOperation(rows, new OperationRow(origin, list)));
    code.append(proofOperation(rows, new OperationRow(origin, new Unpack(new Id<Slot>(0), empty))));
    const block = rows.block(code);
    return proofBody(move(rows), empty, empty, null, block);
}

export function intervals(named: boolean, tail: boolean, skipped: boolean): string {
    const body = example(named, tail, skipped);
    const parts = pattern(body, body.operation(body.root, 0));
    let result = createText();
    for (let i: uint32 = 0; i < parts.count(); i += 1) {
        const part = parts.at(i);
        const where = part.destination;
        const end = part.after;
        if (i !== 0) {
            appendText(result, ",");
        }
        appendNumber(result, part.first);
        appendText(result, ":");
        if (end === null) {
            appendText(result, "*");
        } else {
            appendNumber(result, end);
        }
        appendText(result, ":");
        if (where === null) {
            appendText(result, "-");
        } else {
            appendNumber(result, where.position);
        }
    }
    return finishText(result);
}

export function invalid(other: boolean): uint32 {
    const body = example(false, false, false);
    const parts = pattern(body, body.operation(body.root, other ? 1 : 0));
    return parts.at(parts.count()).first;
}
