// LLD 11. Exercise the published hand-built rows until the source producer lands.
import { int32Type, machineCount, validFixture, machineFixture, fixtureCarrier, fixtureDriver,
    validPair, refuseMalformed, validDriverAndConditions } from "../../../test/program/machine.tsonic.js";
import { kindInt32 } from "../../../frontend/types/domains/domains.js";
import type { ExternalId, InstanceId } from "../../../frontend/core/storage/key.js";
import { Unknown, None, Required, Stated } from "../../../frontend/source/conditions.js";
import { Element } from "../../src/layout/carrier.js";
import { machineCall, MachineSite } from "../../src/printer/machine.js";
import { DriverCalls, Service, type SelectedServices } from "../../src/selection/driver.js";
import { Runtime } from "../../src/runtime/catalog.js";
import { requireMachine } from "../../src/selection/machine.js";
import { runtimeFiles } from "../../src/runtime/files.js";
import { messages } from "../../src/project/messages.js";
import { readerCondition, statedCondition } from "../../libraries/conditions.js";
import { arrayHead } from "../../libraries/homes.js";
import { Item, Link } from "../../libraries/links.js";

class Selected implements SelectedServices {
    instance(id: InstanceId): Service {
        return new Service(`Begin${id.position}`, true);
    }
    external(id: ExternalId): Service {
        return new Service(`Service${id.position}`, id.position < 2);
    }
}

function checkDriver(): void {
    const calls = new DriverCalls(fixtureDriver(), 1, 4, new Selected());
    if (calls.entry(new Service("Main", false), "owner") !== "Begin0(owner)" ||
        calls.registration("owner", "stop", "accept") !== "stop = Service0(owner, accept)" ||
        calls.report("owner", "failure") !== "Service1(owner, failure)" ||
        calls.preserve("owner", "payload") !== "Service2(payload)" ||
        calls.offer("owner", "error") !== "Service3(ref error)") throw new Error("Incorrect driver route");
    let item = new Item(new Link("input", "Surface", "member", 0));
    if (!is<Unknown>(readerCondition(item, "whole", 0))) throw new Error("Unknown condition");
    item.condition = new Required();
    if (!is<Required>(readerCondition(item, "whole", 0))) throw new Error("Raw condition");
    item.condition = statedCondition("nothing", "");
    if (!is<None>(readerCondition(item, "whole", 0))) throw new Error("Absent condition");
    item.condition = statedCondition("text", "no overlap");
    if (!is<Stated>(readerCondition(item, "whole", 0))) throw new Error("Stated condition");
}

function checkStorage(): void {
    const array = arrayHead();
    let seen = false;
    for (const fact of array.facts) {
        if (fact.name !== "storage") continue;
        if (seen || fact.subject !== "type" || fact.position !== 0 || fact.value !== "stored")
            throw new Error("Invalid CLR array content");
        seen = true;
    }
    if (!seen) throw new Error("Missing CLR array content");
}

function checkShapes(): void {
    if (!validDriverAndConditions() || !refuseMalformed() || validFixture(machineCount))
        throw new Error("Invalid shared machine fixture");
    for (let success: uint32 = 0; success <= 5; success++) {
        for (let failure: uint32 = 0; failure <= 5; failure++) {
            const allowed = success < 5 && (failure === 0 ||
                (failure === 1 && (success === 1 || success === 3 || success === 4)) ||
                (failure === 4 && success === 4));
            if (validPair(success, failure) !== allowed) throw new Error("Invalid order pair");
        }
    }
    checkDriver();
    checkStorage();
}

export function fixtureProgram(): string {
    checkShapes();
    let used = new Runtime();
    const element = new Element(int32Type, kindInt32, "int", false, false);
    let calls: string[] = [];
    for (let i: uint32 = 0; i < machineCount; i++) {
        if (!validFixture(i)) throw new Error(`Malformed action ${i}`);
        const fixture = machineFixture(i);
        if (fixture === null) throw new Error("Missing row");
        const target = fixture.target;
        let site = new MachineSite(target.type, i, element, fixtureCarrier(target.type), true);
        site.indexed.absence = "default(int?)";
        let names: string[] = [];
        for (let j: uint32 = 0; j < fixture.inputs.types().count(); j++) names.add(`arg${j}`);
        requireMachine(used, target, false);
        calls.add(machineCall(target, site, names));
    }
    const files = runtimeFiles(used);
    return files.join(",") + "\n" + calls.join("\n") + "\n" + messages().text;
}
