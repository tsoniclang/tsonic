import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { ModuleConstantKey } from "@core/storage/key";
import { Account } from "@evaluate/state/account";
import { Machine } from "@evaluate/state/machine";
import { Escaped, Produced, Refused } from "@evaluate/state/outcome";
import { type Cell, type ObjectId, ObjectMark } from "@evaluate/state/value";
import { run } from "@evaluate/control/run";
import { Evaluation } from "@program/evaluation/evaluation";
import { Error, type ImplicitlyCopyable, is, move, type owned, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { Scalar } from "@types/domains/value";
import type { JavaScriptRequest } from "../../src/selection/request.js";

// The program stays read-only. The machine owns the returned log and its arrays.
class Answer {
    readonly name: string;
    readonly machine: Machine;
    readonly log: ObjectId | null;
    readonly fault: string | null;
    readonly steps: uint32;

    constructor(name: string, machine: owned<Machine>, log: ObjectId | null, fault: string | null, steps: uint32) {
        this.name = name;
        this.machine = move(machine);
        this.log = log;
        this.fault = fault;
        this.steps = steps;
    }
}

function object(cell: Cell): ObjectId {
    const value = cell.value;
    if (!is<Id<ObjectMark>>(value)) throw new Error("Expected the log or an array");
    return value;
}

export function evaluateEntry(request: JavaScriptRequest, position: uint32): Answer {
    const entry = rowAt(request.selection.entries, position);
    let ready = new PairIndex();
    for (let i: uint32 = 0; i < request.program.constants(); i += 1) {
        ready.insert(i, 0, request.program.constant(new Id<ModuleConstantKey>(i)).value.position);
    }
    const source = new Evaluation(request.program.rows, request.program.types, entry.instance, false, ready);
    let account = new Account(4000000, 1024, 64000000);
    let machine = new Machine();
    const outcome = run(machine, source, account);
    if (is<Escaped>(outcome)) return new Answer(entry.name, move(machine), null, outcome.fault.label, account.usedSteps());
    if (is<Refused>(outcome)) throw new Error(outcome.shortage.resource.label);
    if (!is<Produced>(outcome)) throw new Error("The checker accepted an entry that the interpreter could not run");
    return new Answer(entry.name, move(machine), object(outcome.value), null, account.usedSteps());
}

class Bits implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    constructor(high: uint32, low: uint32) { this.high = high; this.low = low; }
}

// No index means the scalar field itself. An index selects a cell of an array field.
export function eventBits(answer: Answer, field: uint32, index: uint32 | null): Bits {
    const log = answer.log;
    if (log === null) throw new Error("No returned log");
    const part = answer.machine.memory.read(log, field);
    const value = index === null ? part.value : answer.machine.memory.read(object(part), index).value;
    if (!is<Scalar>(value)) throw new Error("Expected a scalar in the log");
    return new Bits(value.bits.high, value.bits.low);
}
