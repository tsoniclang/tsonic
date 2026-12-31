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
import { AboveMinimum, None, Required, Residual, Stated } from "../../../frontend/source/conditions.js";
import { Element, carrierType } from "../../src/layout/carrier.js";
import { ListAction, SliceAction } from "../../../frontend/core/operations/machine.js";
import { machineCall } from "../../src/printer/machine/machine.js";
import { Symbols } from "../../src/printer/types.js";
import { SourceFiles, Tree } from "../../src/tree/tree.js";
import { MachineUnit } from "../../src/tree/expression.js";
import { Indexed, listAction, sliceAction } from "../../src/printer/indexed.js";
import { Runtime, requireMachine } from "../../src/tree/catalog.js";
import { indexedMethod, machineMethod } from "../../src/selection/machine.js";
import { runtimeFiles } from "../../src/runtime/files.js";
import { messages } from "../../src/project/messages.js";
import { Answer } from "../../../command/project/answer.js";
import { Findings } from "../../../command/output/finding.js";
import { SourceType } from "../../../command/project/question.js";
import { SourceProject } from "../../../frontend/project/project.js";
import type { StatementInput } from "../../../frontend/project/input-data.js";
import { rowAt, rowCount, type List } from "../../../frontend/platform/list.js";
import { Requires } from "../../../frontend/source/facts.js";
import { publish } from "../../command/links.js";
import { Library } from "../../libraries/describe.js";
import { Assemblies } from "../../libraries/packages/assemblies.js";
import { Spellings } from "../../libraries/packages/identity.js";
import { arrayHead, head } from "../../libraries/homes.js";
import { Fact, Item, Link } from "../../libraries/links.js";

function checkReader(): void {
    let lib = new Library("Surface");
    lib.items.push(new Item(new Link("input", "Surface", "unknown", 0)));
    let raw = new Item(new Link("input", "Surface", "raw", 1));
    raw.whole("requires", "required");
    raw.facts.push(new Fact("input", 1, "requires", "text", "no overlap"));
    lib.items.push(move(raw));
    let checked = new Item(new Link("input", "Surface", "checked", 2));
    checked.whole("requires", "nothing");
    checked.facts.push(new Fact("input", 0, "requires", "minimum", ""));
    lib.items.push(move(checked));
    let project = new SourceProject(false);
    let findings = new Findings();
    {
        let answer = new Answer(project, findings);
        publish([move(lib)], new SourceType("", "", ""), answer);
    }
    const rows: borrow<List<StatementInput>> = project.input.statements;
    if (!findings.none() || rowCount(rows) !== 4) {
        throw new Error("Expected one row for each known condition");
    }
    for (let i: uint32 = 0; i < 4; i++) {
        const input = rowAt(rows, i);
        const row = input.row;
        const position: uint32 = i === 1 ? 1 : 0;
        if (
            input.id !== (i < 2 ? "input::Surface::raw" : "input::Surface::checked") ||
            row === null ||
            !row.subject.called(i % 2 === 0 ? "whole" : "input") ||
            row.position !== position
        ) {
            throw new Error("Wrong subject or slot for a native condition");
        }
        const rule = row.fact;
        if (!is<Requires>(rule)) {
            throw new Error("Expected a requires fact");
        }
        const evidence = rule.evidence;
        if (i === 0 && !is<Required>(evidence)) {
            throw new Error("Raw condition");
        }
        if (i === 2 && !is<None>(evidence)) {
            throw new Error("Proved absence");
        }
        if (i === 1 || i === 3) {
            if (!is<Stated>(evidence)) {
                throw new Error("Stated condition");
            }
            const condition = evidence.condition;
            if (i === 1 && (!is<Residual>(condition) || condition.text !== "no overlap")) {
                throw new Error("Wrong residual");
            }
            if (i === 3 && !is<AboveMinimum>(condition)) {
                throw new Error("Wrong minimum");
            }
        }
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
        storageFacts(head(set.rows[0], "System.Threading.Tasks." + name + "\u00601", names, ""), "pending", 1);
    }
    storageFacts(head(set.rows[0], "System.Tuple\u00602", names, ""), "stored", 2);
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
    const filesById = new SourceFiles(new Map<uint32, string>(), new Map<uint32, string>(), new Map<uint32, uint32>());
    const symbols = new Symbols(new Tree(), [], true, move(filesById));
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
            const method = indexedMethod(op);
            if (method.name === "Pop") {
                // The writer gives a removed last element as an OptionalElement and not as a call.
                calls.push("(arg0.Count() > 0U ? arg0.RemoveKnown(arg0.Count() - 1U) : default(int?))");
                continue;
            }
            calls.push(
                is<ListAction>(op)
                    ? listAction(symbols, method, layout, names, "")
                    : sliceAction(method, layout, names, ""),
            );
            continue;
        }
        const carrier = fixtureCarrier(target.type);
        const owner = carrier === null ? "" : carrierType(carrier, element);
        const method = machineMethod(op);
        requireMachine(used, method);
        const unit = new MachineUnit(method, owner, "int", true);
        calls.push(machineCall(symbols.executor, unit, names, "", false));
    }
    const files = runtimeFiles(used);
    return files.join(",") + "\n" + calls.join("\n") + "\n" + messages().text;
}
