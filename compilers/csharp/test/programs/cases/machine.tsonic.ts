// LLD 11. Use the shared action fixtures to exercise every selected CLR instruction.
import {
    int32Type,
    machineCount,
    validFixture,
    machineFixture,
    fixtureCarrier,
    validPair,
    refuseMalformed,
    validDriverAndConditions,
} from "../../../test/program/machine.tsonic.js";
import { kindInt32 } from "../../../frontend/types/domains/domains.js";
import { Unknown, None, Required, Stated } from "../../../frontend/source/conditions.js";
import { Element, carrierType } from "../../src/layout/carrier.js";
import { ListAction, SliceAction } from "../../../frontend/core/operations/machine.js";
import { machineCall } from "../../src/printer/machine.js";
import { MachineUnit } from "../../src/tree/expression.js";
import { Indexed, listAction, sliceAction } from "../../src/printer/indexed.js";
import { Runtime, requireMachine } from "../../src/runtime/catalog.js";
import { indexedMethod, machineMethod } from "../../src/selection/machine.js";
import { runtimeFiles } from "../../src/runtime/files.js";
import { messages } from "../../src/project/messages.js";
import { readerCondition, statedCondition } from "../../libraries/conditions.js";
import { Assemblies } from "../../libraries/packages/assemblies.js";
import { Spellings } from "../../libraries/packages/identity.js";
import { arrayHead, head } from "../../libraries/homes.js";
import { Item, Link } from "../../libraries/links.js";

function checkReader(): void {
    let item = new Item(new Link("input", "Surface", "member", 0));
    if (!is<Unknown>(readerCondition(item, "whole", 0))) {
        throw new Error("Unknown condition");
    }
    item.condition = new Required();
    if (!is<Required>(readerCondition(item, "whole", 0))) {
        throw new Error("Raw condition");
    }
    item.condition = statedCondition("nothing", "");
    if (!is<None>(readerCondition(item, "whole", 0))) {
        throw new Error("Absent condition");
    }
    item.condition = statedCondition("text", "no overlap");
    if (!is<Stated>(readerCondition(item, "whole", 0))) {
        throw new Error("Stated condition");
    }
}

function storageFacts(item: Item, expected: string, count: uint32): void {
    let seen: uint32 = 0;
    for (const fact of item.facts) {
        if (fact.name === "sendable" || fact.name === "shareable") {
            throw new Error("Unexpected transfer claim");
        }
        if (fact.name !== "storage") {
            continue;
        }
        if (fact.subject !== "type" || fact.position !== seen || fact.value !== expected) {
            throw new Error("Invalid content of " + item.name);
        }
        seen++;
    }
    if (seen !== count) {
        throw new Error("Missing content of " + item.name);
    }
}

function checkStorage(runtime: string): void {
    storageFacts(arrayHead(), "stored", 1);
    let set = new Assemblies(50000000, 1000000);
    set.add(runtime, true);
    const names = new Spellings(set.spellings, "System.Threading.Tasks");
    for (const name of ["Task", "ValueTask", "TaskCompletionSource"]) {
        storageFacts(head(set.rows[0], "System.Threading.Tasks." + name + "\u00601", names), "pending", 1);
    }
    storageFacts(head(set.rows[0], "System.Tuple\u00602", names), "stored", 2);
}

function checkShapes(): void {
    if (!validDriverAndConditions() || !refuseMalformed() || validFixture(machineCount)) {
        throw new Error("Invalid shared machine fixture");
    }
    for (let success: uint32 = 0; success <= 5; success++) {
        for (let failure: uint32 = 0; failure <= 5; failure++) {
            const allowed = success < 5 && (failure === 0 || failure === 1 || failure === 4);
            if (validPair(success, failure) !== allowed) {
                throw new Error("Invalid order pair");
            }
        }
    }
    checkReader();
}

export function fixtureProgram(runtime: string): string {
    checkShapes();
    checkStorage(runtime);
    let used = new Runtime();
    const element = new Element(int32Type, kindInt32, "int", false, false);
    let calls: string[] = [];
    for (let i: uint32 = 0; i < machineCount; i++) {
        if (!validFixture(i)) {
            throw new Error(`Malformed action ${i}`);
        }
        const fixture = machineFixture(i);
        if (fixture === null) {
            throw new Error("Missing row");
        }
        const target = fixture.target;
        const op = target.operation;
        let names: string[] = [];
        for (let j: uint32 = 0; j < fixture.inputs.types().count(); j++) {
            names.push(`arg${j}`);
        }
        if (is<ListAction | SliceAction>(op)) {
            used.collections = true;
            let layout = new Indexed();
            layout.absence = "default(int?)";
            const method = indexedMethod(op);
            calls.push(
                is<ListAction>(op)
                    ? listAction(method, layout, names, `${i}U`)
                    : sliceAction(method, layout, names, `${i}U`),
            );
            continue;
        }
        const carrier = fixtureCarrier(target.type);
        const owner = carrier === null ? "" : carrierType(carrier, element);
        const method = machineMethod(op);
        requireMachine(used, method);
        const unit = new MachineUnit(method, owner, "int", true);
        calls.push(machineCall(unit, names, `${i}U`, false));
    }
    const files = runtimeFiles(used);
    return files.join(",") + "\n" + calls.join("\n") + "\n" + messages().text;
}
