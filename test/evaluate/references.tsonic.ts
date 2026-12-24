import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { Block } from "../../src/core/block.js";
import { Body, BodyRows } from "../../src/core/body.js";
import { ArrayBuild, ArrayFill, Begin, Widen } from "../../src/core/build.js";
import { BuiltInTarget, Call } from "../../src/core/call.js";
import { OpenCompute, Test } from "../../src/core/compute.js";
import { type Operation, OperationRow } from "../../src/core/operation.js";
import type { Place, Taken } from "../../src/core/place.js";
import { Run } from "../../src/core/run.js";
import type { Slot } from "../../src/core/slot.js";
import { Borrow, Write } from "../../src/core/transfer.js";
import { References } from "../../src/instances/part.js";
import { Error, move, type uint32 } from "../../src/platform/core.js";
import { opAdd } from "../../src/syntax/operators.js";
import { OpenOperation } from "../../src/types/open-numbers.js";
import { builtError } from "../../src/types/operations.js";
import { readPassing, type TypeId, type TypeRow } from "../../src/types/type-rows.js";
import { origin } from "./builder.tsonic.js";

function type(position: uint32): TypeId { return new Id<TypeRow>(position); }

// Each type of the operation is another one, in the order of its fields: 10, 11 and 12.
function sample(name: string): Operation {
    const slot = new Id<Slot>(0);
    const place = new Id<Place>(0);
    const value: Taken = slot;
    if (name === "Begin") return new Begin(slot, type(10));
    if (name === "ArrayBuild") return new ArrayBuild(slot, type(10), new Run<Taken>(0, 0));
    if (name === "ArrayFill") return new ArrayFill(slot, type(10));
    if (name === "Widen") return new Widen(slot, type(10), type(11), value);
    if (name === "Write") return new Write(place, value, type(10));
    if (name === "Borrow") return new Borrow(slot, place, readPassing, type(10));
    if (name === "BuiltInTarget") return new Call(slot, new BuiltInTarget(builtError, type(10)), new Run<Taken>(0, 0));
    if (name === "OpenCompute") return new OpenCompute(slot, new OpenOperation(opAdd, type(10), false), place, place, false);
    if (name === "Test") return new Test(slot, place, new Run<TypeRow>(0, 0), type(10), type(11));
    throw new Error("Unknown operation");
}

// The types of the operation that an instance translates, two digits for each. Those with a layout come first, and 99 ends them.
export function translated(name: string): uint32 {
    let rows = new BodyRows();
    let operations = new IdList<OperationRow>();
    operations.append(rows.operations.add(new OperationRow(origin(), sample(name))));
    const root: Block = rows.block(operations);
    const none = new Run<Slot>(0, 0);
    const body = new Body(move(rows), none, none, null, root);
    let references = new References();
    references.collect(body);
    let digits: uint32 = 0;
    for (let i: uint32 = 0; i < references.types.count(); i += 1) digits = digits * 100 + references.types.at(i).position;
    digits = digits * 100 + 99;
    for (let i: uint32 = 0; i < references.asked.count(); i += 1) digits = digits * 100 + references.asked.at(i).position;
    return digits;
}
