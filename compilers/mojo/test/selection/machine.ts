// LLD 10. Supply the rows at the writer boundary before the shared driver
// producer is enabled. Only the test passes a hand-filled Selection.
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { Allocate, Atomic, Enclose, Init, Interior, Open, Storage, type MachineTarget } from "@core/operations/machine";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import { Error, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { Selection } from "@program/targets/selection/selection";
import { kindBlock, kindInt32, kindUnsafeCell, kindWord } from "@types/domains/domains";
import type { Types } from "@types/formation/formation";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { Link } from "../../src/emit/frame/link.js";
import { interiorName, storageName } from "../../src/emit/operations/machine.js";
import { wordName } from "../../src/emit/operations/word.js";
import { loopInput, valueType } from "../../src/emit/types/typing.js";
import { Layout } from "../../src/layout/layout.js";
import { emitSelected, type MojoEmission } from "../../src/project/emission.js";
import { OutputOrder, selectForOutput } from "../../src/selection/exports.js";
import { OutputNames } from "../../src/selection/names.js";
import type { MojoOptions } from "../../src/selection/options.js";
import { selectLinks } from "../../src/selection/select.js";
import { conventionRead } from "../../src/tree/type.js";

export function selectionOf(program: Program, options: MojoOptions): Selection {
    const selection = selectForOutput(program, options.entries, null, null, null);
    if (is<Refusal>(selection)) {
        throw new Error(selection.message);
    }
    return move(selection);
}

export function firstInput(program: Program, selection: Selection): TypeId {
    const signature = program.instance(rowAt(selection.entries, 0).instance).signature;
    return program.input(program.at(signature.inputs, 0)).type;
}

export function otherBody(program: Program): InstanceId {
    const main = program.main;
    if (main === null || program.instances() !== 2) {
        throw new Error("Expected an application with one other body");
    }
    return new Id<InstanceKey>(main.position === 0 ? 1 : 0);
}

export function selectedEmission(program: Program, options: MojoOptions, selection: Selection): MojoEmission {
    const order = new OutputOrder(program, selection);
    return emitSelected(program, order, options, null, null, null);
}

export function addCarriers(types: mut<Types>): void {
    const item = types.primitive(kindInt32);
    let args = new IdList<TypeRow>();
    args.append(item);
    types.library(kindBlock, args);
    types.library(kindUnsafeCell, args);
    types.library(kindWord, args);
}

export function selectedInput(program: Program, options: MojoOptions, selection: Selection): boolean {
    const executor = selection.driver.executor;
    if (executor === null) {
        return false;
    }
    const order = new OutputOrder(program, selection);
    const functions = selectLinks(program, order, options.links);
    if (is<Refusal>(functions)) {
        throw new Error(functions.message);
    }
    const layout = new Layout(program, selection, functions.calls());
    const previous: ExecutorPlan | null = null;
    const names = new OutputNames(program, order, layout, move(functions), selection.entries, null, previous, null);
    let link = new Link(program, layout, names, "fixture", false);
    const input = loopInput(link);
    const actual = valueType(link, executor);
    if (!input.convention.same(conventionRead) || !input.type.same(actual)) {
        return false;
    }
    let carriers: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.at(type).open || program.types.carrier(type) === null) {
            continue;
        }
        const form = valueType(link, type);
        const cached = valueType(link, type);
        if (!form.same(cached)) {
            return false;
        }
        carriers += 1;
    }
    return carriers === 3;
}

export function operationName(target: MachineTarget): string {
    const op = target.operation;
    if (is<Storage>(op) && !is<Allocate>(op.action)) {
        return storageName(op).name;
    }
    if (is<Interior>(op) && !is<Enclose>(op.action) && !is<Open>(op.action)) {
        return interiorName(op).name;
    }
    if (is<Atomic>(op) && !is<Init>(op.action)) {
        return wordName(op).name;
    }
    return "";
}

// Only the carrier wrapper is supplied here until Word has a source
// declaration. Use the checked input of the instantiated function.
export function wordElement(program: Program, generic: boolean): TypeId {
    const entry = program.entry(0).instance;
    if (generic && program.instances() !== 2) {
        throw new Error("Missing closed generic body");
    }
    const body = generic ? new Id<InstanceKey>(entry.position === 0 ? 1 : 0) : entry;
    const signature = program.instance(body).signature;
    const element = program.input(program.at(signature.inputs, 0)).type;
    if (program.types.at(element).open) {
        throw new Error("Expected a closed input");
    }
    return element;
}

export function addWord(types: mut<Types>, element: TypeId): void {
    let args = new IdList<TypeRow>();
    args.append(element);
    types.library(kindWord, args);
}
