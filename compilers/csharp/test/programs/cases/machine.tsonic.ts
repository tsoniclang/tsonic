// LLD 11. Exercise the published hand-built rows until the source producer lands.
import {
    int32Type,
    machineCount,
    validFixture,
    machineFixture,
    fixtureCarrier,
    fixtureDriver,
    validPair,
    refuseMalformed,
    validDriverAndConditions,
} from "../../../test/program/machine.tsonic.js";
import { kindInt32 } from "../../../frontend/types/domains/domains.js";
import type { ExternalId, InstanceId } from "../../../frontend/core/storage/key.js";
import { Unknown, None, Required, Stated } from "../../../frontend/source/conditions.js";
import { Element } from "../../src/layout/carrier.js";
import { machineCall, MachineSite } from "../../src/printer/machine.js";
import { appendRow, createList } from "../../../frontend/platform/list.js";
import { CallbackExecutor, Writes, writesNothing } from "../../../frontend/source/facts.js";
import {
    CallRule,
    CallTiming,
    ExternalRules,
    Failures,
    InputRules,
    OperationPlatform,
    OperationRule,
    OperationSupport,
    ParameterRule,
    Passing,
    type PlaceRule,
} from "../../../frontend/source/external.js";
import { DriverCalls, Service, nativeService, type SelectedServices } from "../../src/selection/driver.js";
import { Runtime } from "../../src/runtime/catalog.js";
import { requireMachine } from "../../src/selection/machine.js";
import { runtimeFiles } from "../../src/runtime/files.js";
import { messages } from "../../src/project/messages.js";
import { readerCondition, statedCondition } from "../../../reader/conditions.js";
import { Assemblies } from "../../../reader/packages/assemblies.js";
import { Spellings } from "../../../reader/packages/identity.js";
import { arrayHead, head } from "../../../reader/homes.js";
import { Item, Link } from "../../../reader/links.js";

class Selected implements SelectedServices {
    instance(id: InstanceId): Service {
        return new Service(`Begin${id.position}`, true);
    }
    external(id: ExternalId): Service {
        return new Service(`Service${id.position}`, id.position === 0);
    }
}

function parameter(context: CallbackExecutor | null): ParameterRule {
    const fresh = context !== null && context.fresh;
    const calls = new CallRule(true, new CallTiming(fresh, false), null, false, fresh);
    const passing = new Passing(fresh, false, null, null, context);
    return new ParameterRule(new Writes(writesNothing, writesNothing), passing, null, calls, null);
}

function rules(context: CallbackExecutor | null, caller: boolean): ExternalRules {
    let inputs = createList<ParameterRule>();
    appendRow(inputs, parameter(context));
    const platform = new OperationPlatform(null, null, false, caller);
    const effects = new OperationRule(
        new Failures(true, false, false),
        true,
        true,
        new OperationSupport(null, null, null, false),
        platform,
    );
    const receiver = context !== null && !context.fresh ? parameter(null) : null;
    return new ExternalRules(
        "fixture",
        true,
        effects,
        move(receiver),
        new InputRules(move(inputs), createList<PlaceRule>()),
    );
}

function checkEntry(): void {
    const entered = rules(new CallbackExecutor(false), false);
    const fresh = rules(new CallbackExecutor(true), false);
    const ordinary = rules(null, true);
    const needs = new Service("Work", true);
    const closed = new Service("Job", false);
    if (
        nativeService("Read", ordinary).call("owner", []) !== "Read(owner)" ||
        nativeService("Submit", fresh).call("", ["Job"]) !== "Submit(Job)" ||
        needs.callback(ordinary, 0, "owner") !== "() => Work(owner)" ||
        needs.callback(entered, 1, "") !== "Work" ||
        closed.callback(entered, 1, "") !== "_ => Job()" ||
        closed.callback(fresh, 0, "") !== "Job"
    ) {
        throw new Error("Incorrect callback executor");
    }
}

function checkDriver(): void {
    const calls = new DriverCalls(fixtureDriver(), 1, 3, 14, new Selected());
    if (
        calls.entry(new Service("Main", false), "owner") !== "Begin0(owner)" ||
        calls.report("owner", "failure") !== "Service0(owner, failure)" ||
        calls.preserve("owner", "payload") !== "Service1(payload)" ||
        calls.offer("owner", "error") !== "Service2(ref error)"
    ) {
        throw new Error("Incorrect driver route");
    }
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
    checkDriver();
    checkEntry();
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
        let site = new MachineSite(target.type, i, element, fixtureCarrier(target.type), true);
        site.indexed.absence = "default(int?)";
        let names: string[] = [];
        for (let j: uint32 = 0; j < fixture.inputs.types().count(); j++) {
            names.add(`arg${j}`);
        }
        requireMachine(used, target, false);
        calls.add(machineCall(target, site, names));
    }
    const files = runtimeFiles(used);
    return files.join(",") + "\n" + calls.join("\n") + "\n" + messages().text;
}
