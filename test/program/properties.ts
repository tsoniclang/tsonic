import { Id } from "../../src/base/id.js";
import { IdList } from "../../src/base/id-list.js";
import { Table } from "../../src/base/table.js";
import type { InstanceKey } from "../../src/core/key.js";
import { Origin, roleWritten } from "../../src/core/origin.js";
import { Run } from "../../src/core/run.js";
import type { Declaration } from "../../src/names/declaration.js";
import { domainUInt32 } from "../../src/names/standard.js";
import { NumericBits } from "../../src/platform/bits.js";
import { move, type mut, type owned, type uint32 } from "../../src/platform/core.js";
import type { Site } from "../../src/program/boundary.js";
import { ClassLayout, Cleanup, Field, type CleanupPart } from "../../src/program/layout.js";
import { Program, ProgramRows } from "../../src/program/program.js";
import type { Node } from "../../src/syntax/node.js";
import { kindBoolean, kindFixedArray, kindInterface, kindMutex, kindNominal, kindShared, kindTask,
    kindWeak, type Kind } from "../../src/types/domains.js";
import { Types } from "../../src/types/formation.js";
import { mutablePassing, ownedPassing, readPassing, type PassingMode, type TypeId,
    type TypeRow } from "../../src/types/type-rows.js";
import { Scalar } from "../../src/types/value.js";

function declared(types: mut<Types>, number: uint32): TypeId {
    return types.nominal(new Id<Declaration>(number), new IdList<TypeRow>(), kindNominal);
}

function layout(rows: mut<ProgramRows>, type: TypeId, item: TypeId, mode: PassingMode): void {
    const origin = new Origin(new Id<Node>(0), roleWritten);
    let fields = new IdList<Field>();
    fields.append(rows.fields.add(new Field(origin, "stored", item, mode)));
    const selection = rows.pool.run(fields);
    rows.addClass(new ClassLayout(origin, type, "Sample", false, selection));
}

function wrap(types: mut<Types>, family: Kind, item: TypeId): TypeId {
    let inputs = new IdList<TypeRow>();
    inputs.append(item);
    return types.library(family, inputs);
}

function array(types: mut<Types>, item: TypeId, count: uint32): TypeId {
    let inputs = new IdList<TypeRow>();
    inputs.append(item);
    inputs.append(types.constant(Scalar.number(domainUInt32, new NumericBits(0, count))));
    return types.library(kindFixedArray, inputs);
}

export class Sample {
    program: Program;
    selected: IdList<TypeRow>;

    constructor(program: owned<Program>, selected: owned<IdList<TypeRow>>) {
        this.program = move(program);
        this.selected = move(selected);
    }
}

export function sample(): Sample {
    let types = new Types();
    let rows = new ProgramRows();
    let selected = new IdList<TypeRow>();
    const flag = types.primitive(kindBoolean);
    const read = declared(types, 0);
    const write = declared(types, 1);
    const left = declared(types, 2);
    const right = declared(types, 3);
    const hook = declared(types, 4);
    const restricted = declared(types, 5);
    const back = wrap(types, kindShared, left);
    layout(rows, read, flag, readPassing);
    layout(rows, write, flag, mutablePassing);
    layout(rows, left, right, ownedPassing);
    layout(rows, right, back, ownedPassing);
    layout(rows, hook, flag, ownedPassing);
    layout(rows, restricted, flag, ownedPassing);
    rows.addCleanup(new Cleanup(hook, new Id<InstanceKey>(0), new Run<CleanupPart>(0, 0)));
    rows.restrictMethods(right, true, false);
    rows.restrictMethods(restricted, true, false);
    selected.append(flag);
    selected.append(read);
    selected.append(write);
    selected.append(array(types, write, 0));
    selected.append(array(types, write, 1));
    selected.append(left);
    selected.append(right);
    selected.append(back);
    selected.append(hook);
    selected.append(restricted);
    selected.append(wrap(types, kindWeak, restricted));
    selected.append(wrap(types, kindMutex, restricted));
    selected.append(wrap(types, kindTask, restricted));
    selected.append(types.nominal(new Id<Declaration>(6), new IdList<TypeRow>(), kindInterface));
    selected.append(declared(types, 7));
    const program = new Program(move(types), move(rows), new Table<Node, Site>(), null);
    return new Sample(move(program), move(selected));
}

export function properties(input: Sample, position: uint32): string {
    const facts = input.program.types.properties(input.selected.at(position));
    return (facts.borrows ? "borrow " : "") + (facts.bitwise ? "bits " : "")
        + (facts.sendable ? "send " : "") + (facts.shareable ? "share" : "");
}
