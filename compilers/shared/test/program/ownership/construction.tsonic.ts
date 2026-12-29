import { proofRows, proofOperation, proofBody } from "../../lowering/proof.tsonic.js";
import { EntryPoints, noDriver } from "../../../src/program/rows/driver.js";
import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { Table } from "../../../src/base/identity/table.js";
import { BodyRows } from "../../../src/core/bodies/body.js";
import {
    FirstStore,
    type LivePlace,
    Occupied,
    type RemainingParts,
    Impossible,
    Possible,
    Replace,
    type Route,
    Start,
    type Waiting,
} from "../../../src/core/bodies/release.js";
import { Facts, neverFails, OperationFacts, Outcome, type Use, Verified } from "../../../src/core/bodies/verified.js";
import type { Proof } from "../../../src/core/bodies/ways.js";
import { Begin, Complete } from "../../../src/core/operations/build.js";
import { type OperationId, OperationRow } from "../../../src/core/operations/operation.js";
import { Write } from "../../../src/core/operations/transfer.js";
import { type Field, RecordLayout } from "../../../src/core/storage/layout.js";
import { Origin, roleWritten } from "../../../src/core/storage/origin.js";
import { FieldStep, Place, type Step } from "../../../src/core/storage/place.js";
import { Run, type BodyPool, type ProgramPool, type VerifiedPool } from "../../../src/core/storage/run.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import { move, type mut, type uint32 } from "../../../src/platform/core.js";
import { createList } from "../../../src/platform/list.js";
import { construction } from "../../../src/program/reads/construction.js";
import type { Site } from "../../../src/program/rows/boundary.js";
import { Outline } from "../../../src/program/rows/outline.js";
import { Program, ProgramRows } from "../../../src/program/rows/program.js";
import type { Lines } from "../../../src/source/position.js";
import type { Node } from "../../../src/syntax/nodes/node.js";
import { Types } from "../../../src/types/formation/formation.js";
import type { TypeRow } from "../../../src/types/rows/type-rows.js";

function layout(change: string): Program {
    let rows = new ProgramRows();
    if (change !== "unknown") {
        const count: uint32 = change === "empty" ? 0 : change === "short" ? 3 : 2;
        rows.addRecord(new RecordLayout(new Id<TypeRow>(0), new Run<Field, ProgramPool>(0, count)));
    }
    return new Program(
        new Types(),
        move(rows),
        new Table<Node, Site>(),
        createList<Lines>(),
        new EntryPoints(null, noDriver),
    );
}

function write(rows: mut<BodyRows>, field: uint32, change: string): OperationId {
    const type = new Id<TypeRow>(1);
    let steps = new IdList<Step>();
    if (change !== "whole") {
        steps.append(rows.steps.add(new FieldStep(field, type)));
    }
    if (change === "nested") {
        steps.append(rows.steps.add(new FieldStep(0, type)));
    }
    const root = new Id<Slot>(change === "other" ? 1 : 0);
    const place = rows.places.add(new Place(root, rows.pool.run(steps), type));
    const origin = new Origin(new Id<Node>(0), roleWritten);
    return proofOperation(rows, new OperationRow(origin, new Write(place, new Id<Slot>(2), null)));
}

function record(f: mut<Facts>, id: OperationId, change: string, store: boolean): void {
    let starts = new IdList<Start>();
    if (store) {
        starts.append(f.starts.add(new Start(new Replace(id), null, null)));
        f.answers.append(new Impossible(new Id<Proof>(0)));
        f.replaced.append(null);
        if (change !== "none") {
            starts.append(f.starts.add(new Start(new Replace(id), null, null)));
            f.answers.append(new Possible(new Id<Route>(0)));
            f.replaced.append(f.replacements.add(new FirstStore()));
        }
        if (change === "later" || change === "twice") {
            starts.append(f.starts.add(new Start(new Replace(id), new Id<Waiting>(0), null)));
            f.answers.append(new Possible(new Id<Route>(1)));
            if (change === "later") {
                f.replaced.append(f.replacements.add(new Occupied(new Id<RemainingParts>(0))));
            } else {
                f.replaced.append(f.replacements.add(new FirstStore()));
            }
        }
    }
    const reached = change !== "dead";
    f.operations.append(
        new OperationFacts(
            new Outcome(reached, false, reached),
            f.pool.run(starts),
            new Run<LivePlace, VerifiedPool>(0, 0),
            new Run<Waiting, VerifiedPool>(0, 0),
            new Run<Use, VerifiedPool>(0, 0),
        ),
    );
}

// Allocate in a different order from execution. The first write is to field 1.
function example(change: string): Verified {
    let rows = proofRows();
    let f = new Facts(neverFails);
    const origin = new Origin(new Id<Node>(0), roleWritten);
    const object = new Id<Slot>(0);
    const finish = proofOperation(
        rows,
        new OperationRow(origin, new Complete(change === "mismatch" ? new Id<Slot>(1) : object)),
    );
    record(f, finish, change === "unreached" ? "dead" : "", false);
    const start = proofOperation(rows, new OperationRow(origin, new Begin(object, new Id<TypeRow>(0))));
    record(f, start, change === "absent" ? "dead" : "", false);
    let order = new IdList<OperationRow>();
    order.append(start);
    if (change !== "empty") {
        const last = write(rows, change === "duplicate" ? 1 : 0, "");
        record(f, last, "", true);
        const first = write(rows, change === "outside" ? 2 : 1, change);
        record(f, first, change, true);
        order.append(first);
        if (change === "interrupted") {
            order.append(finish);
        }
        order.append(last);
    }
    if (change !== "interrupted") {
        order.append(finish);
    }
    const block = rows.block(order);
    const empty = new Run<Slot, BodyPool>(0, 0);
    return new Verified(proofBody(move(rows), empty, empty, null, block), move(f));
}

export function run(change: string): boolean {
    const program = layout(change);
    const code = example(change);
    const outline = new Outline(code.body);
    const found = construction(program, code, outline, new Id<OperationRow>(change === "wrong" ? 0 : 1));
    if (found === null || found.complete.position !== 0) {
        return false;
    }
    if (change === "invalid") {
        return found.at(found.count()).field === 0;
    }
    if (change === "empty") {
        return found.count() === 0;
    }
    return (
        found.count() === 2 &&
        found.at(0).operation.position === 3 &&
        found.at(0).field === 1 &&
        found.at(1).operation.position === 2 &&
        found.at(1).field === 0
    );
}
