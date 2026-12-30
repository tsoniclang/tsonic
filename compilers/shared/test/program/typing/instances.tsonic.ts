import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";

import {
    Call,
    EvaluationTarget,
    RequirementTarget,
    type Target,
    ValueTarget,
} from "../../../src/core/operations/call.js";
import type { Constant } from "../../../src/core/storage/constant.js";
import { InstanceKey } from "../../../src/core/storage/key.js";
import { OperationRow } from "../../../src/core/operations/operation.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import type { Taken } from "../../../src/core/storage/place.js";
import { Run, type BodyPool } from "../../../src/core/storage/run.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { Keys } from "../../../src/instances/keys.js";
import type { Declaration } from "../../../src/names/declarations/declaration.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { move, type uint32 } from "../../../src/platform/core.js";
import { settled } from "../../../src/program/types/declarations.js";
import { kindInt32, kindString } from "../../../src/types/domains/domains.js";
import { Types } from "../../../src/types/formation/formation.js";
import { noArguments, Quotes, readPassing, type TypeRow } from "../../../src/types/rows/type-rows.js";

export function identities(): boolean {
    let types = new Types();
    const first = new Id<Declaration>(0);
    const second = new Id<Declaration>(1);
    const integer = types.primitive(kindInt32);
    const text = types.primitive(kindString);
    let items = new IdList<TypeRow>();
    items.append(integer);
    items.append(text);
    const a = types.environment(first, items, null);
    const b = types.environment(second, items, null);
    let reverse = new IdList<TypeRow>();
    reverse.append(text);
    reverse.append(integer);
    const c = types.environment(first, reverse, null);
    if (a.actuals.start === b.actuals.start || a.domain !== b.domain) {
        return false;
    }
    let keys = new Keys();
    const original = new InstanceKey(first, integer, a.actuals, null);
    if (keys.lookup(original) !== null) {
        return false;
    }
    const selected = keys.intern(original);
    if (!keys.intern(new InstanceKey(first, integer, b.actuals, null)).same(selected)) {
        return false;
    }
    keys.intern(new InstanceKey(second, integer, a.actuals, null));
    keys.intern(new InstanceKey(first, text, a.actuals, null));
    keys.intern(new InstanceKey(first, null, a.actuals, null));
    keys.intern(new InstanceKey(first, integer, noArguments, null));
    keys.intern(new InstanceKey(first, integer, c.actuals, null));
    // The complete quotation group determines identity. Source offsets do not.
    const place = new Quotes(3, 1, 0);
    const quoted = keys.intern(new InstanceKey(first, integer, a.actuals, place));
    if (
        quoted.same(selected) ||
        !keys.intern(new InstanceKey(first, integer, b.actuals, new Quotes(3, 1, 12))).same(quoted)
    ) {
        return false;
    }
    if (keys.intern(new InstanceKey(first, integer, a.actuals, new Quotes(4, 1, 0))).same(quoted)) {
        return false;
    }
    if (keys.count() !== 8 || keys.at(5).actuals.domain !== c.domain) {
        return false;
    }
    const found = keys.lookup(new InstanceKey(first, integer, a.actuals, null));
    return found !== null && found.same(selected);
}

// Whether a body with this one call can be a closed body of the program, or one that runs while the compiler runs.
function closes(target: Target, early: boolean): boolean {
    let rows = proofRows();
    const node = new Id<Node>(0);
    let operations = new IdList<OperationRow>();
    operations.append(
        proofOperation(
            rows,
            new OperationRow(new Origin(node, roleWritten), new Call(null, target, new Run<Taken, BodyPool>(0, 0))),
        ),
    );
    const root = rows.block(operations);
    const none = new Run<Slot, BodyPool>(0, 0);
    const body = proofBody(move(rows), none, none, null, root);
    try {
        settled(body, early);
    } catch (error) {
        return false;
    }
    return true;
}

function both(target: Target): uint32 {
    let result: uint32 = 0;
    if (closes(target, false)) {
        result += 2;
    }
    if (closes(target, true)) {
        result += 1;
    }
    return result;
}

// One digit for each target: 2 if a body of the program can have it, and 1 if a body that runs while the compiler runs can.
export function open(): uint32 {
    let types = new Types();
    const integer = types.primitive(kindInt32);
    const node = new Id<Node>(1);
    const value = new Id<Constant>(0);
    const made = new EvaluationTarget(node, true);
    const asked = new EvaluationTarget(node, false);
    const body = new Id<InstanceKey>(0);
    let digits: uint32 = both(body);
    digits = digits * 10 + both(new ValueTarget(value, null, readPassing));
    digits = digits * 10 + both(new ValueTarget(value, body, readPassing));
    digits = digits * 10 + both(made);
    digits = digits * 10 + both(new ValueTarget(value, made, readPassing));
    digits = digits * 10 + both(asked);
    digits = digits * 10 + both(new ValueTarget(value, asked, readPassing));
    return digits * 10 + both(new RequirementTarget(integer, new Id<Declaration>(0), noArguments, node, integer));
}
