import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import {
    MachineTarget,
    ReplaceValue,
    validMachineShape,
    validWord,
    Storage,
    storageAllocate,
    storageCapacity,
    storagePut,
    storageRead,
    storageEdit,
    storageTake,
    storageEnd,
    storageTransfer,
    storageSlide,
    storageFree,
    Interior,
    interiorEnclose,
    interiorOpen,
    interiorExclusive,
    interiorAccess,
    interiorInspect,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    FetchAdd,
    ListAction,
    listLen,
    listPush,
    listInsert,
    listAppend,
    listAppendOwned,
    listPop,
    listRemove,
    listSwap,
    listClear,
    listReserve,
    Resize,
    SliceAction,
    slicePart,
    slicePartToChange,
    ScalarUnit,
    scalarCharCode,
    scalarCode8,
    scalarCode16,
    scalarFromCode,
    ErrorAction,
    errorError,
    errorNativeError,
} from "../../src/core/operations/machine.js";
import type { ExternalKey, InstanceKey } from "../../src/core/storage/key.js";
import { rootScope } from "../../src/core/storage/marks.js";
import { Slot, temporarySlot } from "../../src/core/storage/slot.js";
import { is, move, type owned, type uint32 } from "../../src/platform/core.js";
import { Driver, DriverBodies, noDriver, validDriverIds } from "../../src/program/rows/driver.js";
import { AboveMinimum, None, Required, Residual, Stated, Unknown, validEvidence } from "../../src/source/conditions.js";
import { MemoryOrder, acquire, acquireRelease, relaxed, release, sequential } from "../../src/types/builtins/orders.js";
import {
    kindBlock,
    kindBoolean,
    kindInt32,
    kindList,
    kindString,
    kindUnsafeCell,
    kindWord,
} from "../../src/types/domains/domains.js";
import { Types } from "../../src/types/formation/formation.js";
import { carrierBlock, Carrier, carrierUnsafeCell, carrierWord } from "../../src/types/rows/carrier.js";
import {
    mutablePassing,
    ownedPassing,
    ParameterList,
    readPassing,
    type TypeId,
    type TypeRow,
} from "../../src/types/rows/type-rows.js";

export function internedCarriers(): boolean {
    let types = new Types();
    const item = types.primitive(kindInt32);
    let args = new IdList<TypeRow>();
    args.append(item);
    const block = types.library(kindBlock, args);
    const cell = types.library(kindUnsafeCell, args);
    const word = types.library(kindWord, args);
    const list = types.library(kindList, args);
    if (!block.same(types.library(kindBlock, args)) || types.carrier(item) !== null || types.carrier(list) !== null) {
        return false;
    }
    const storage = types.carrier(block);
    const interior = types.carrier(cell);
    const atomic = types.carrier(word);
    if (storage === null || !carrierBlock.same(storage.kind) || !storage.element.same(item)) {
        return false;
    }
    if (interior === null || !carrierUnsafeCell.same(interior.kind) || !interior.element.same(item)) {
        return false;
    }
    if (atomic === null || !carrierWord.same(atomic.kind) || !atomic.element.same(item)) {
        return false;
    }
    let nested = new IdList<TypeRow>();
    nested.append(cell);
    const container = types.library(kindBlock, nested);
    const shape = types.carrier(container);
    return (
        shape !== null &&
        carrierBlock.same(shape.kind) &&
        shape.element.same(cell) &&
        types.argument(container, 0).same(cell)
    );
}

// Local closed type table for the calls below. No source lookup or wrapper names.
// All compound types have int32 elements. optionalInt32 is int32 | null.
export const int32Type = new Id<TypeRow>(0);
export const uint32Type = new Id<TypeRow>(1);
export const uint8Type = new Id<TypeRow>(2);
export const uint16Type = new Id<TypeRow>(3);
export const charType = new Id<TypeRow>(4);
export const textType = new Id<TypeRow>(5);
export const optionalInt32 = new Id<TypeRow>(6);
export const blockInt32 = new Id<TypeRow>(7);
export const cellInt32 = new Id<TypeRow>(8);
export const wordInt32 = new Id<TypeRow>(9);
export const listInt32 = new Id<TypeRow>(10);
export const sliceInt32 = new Id<TypeRow>(11);
export const errorType = new Id<TypeRow>(12);
export const foreignType = new Id<TypeRow>(13);

export function fixtureCarrier(type: TypeId): Carrier | null {
    if (type.same(blockInt32)) {
        return new Carrier(carrierBlock, int32Type);
    }
    if (type.same(cellInt32)) {
        return new Carrier(carrierUnsafeCell, int32Type);
    }
    if (type.same(wordInt32)) {
        return new Carrier(carrierWord, int32Type);
    }
    return null;
}

export function fixtureDriver(): Driver {
    return new Driver(
        new DriverBodies(new Id<InstanceKey>(0), null, null, null),
        foreignType,
        new Id<ExternalKey>(0),
        new Id<ExternalKey>(1),
    );
}

export class MachineFixture {
    readonly target: MachineTarget;
    readonly inputs: ParameterList;
    readonly result: Slot | null;

    constructor(target: MachineTarget, inputs: owned<ParameterList>, result: Slot | null) {
        this.target = target;
        this.inputs = move(inputs);
        this.result = result;
    }

    valid(): boolean {
        const target = this.target;
        const carrier = fixtureCarrier(target.type);
        if (!validMachineShape(target, carrier, this.inputs.types().count())) {
            return false;
        }
        const operation = target.operation;
        if (is<Atomic>(operation)) {
            return validWord(operation, kindInt32, false);
        }
        return true;
    }
}

export const machineCount: uint32 = 41;

function storageFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 0) {
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageAllocate), blockInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, blockInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 1) {
        inputs.append(blockInt32, readPassing);
        const target = new MachineTarget(new Storage(storageCapacity), blockInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 2) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storagePut), blockInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 3) {
        inputs.append(blockInt32, readPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageRead), blockInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, readPassing, null, rootScope()),
        );
    }
    if (index === 4) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageEdit), blockInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 5) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageTake), blockInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 6) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageEnd), blockInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 7) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageTransfer), blockInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 8) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(storageSlide), blockInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 9) {
        inputs.append(blockInt32, ownedPassing);
        const target = new MachineTarget(new Storage(storageFree), blockInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    return null;
}

function interiorFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 10) {
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Interior(interiorEnclose), cellInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, cellInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 11) {
        inputs.append(cellInt32, ownedPassing);
        const target = new MachineTarget(new Interior(interiorOpen), cellInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 12) {
        inputs.append(cellInt32, mutablePassing);
        const target = new MachineTarget(new Interior(interiorExclusive), cellInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 13) {
        inputs.append(cellInt32, readPassing);
        const target = new MachineTarget(new Interior(interiorAccess), cellInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 14) {
        inputs.append(cellInt32, readPassing);
        const target = new MachineTarget(new Interior(interiorInspect), cellInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, readPassing, null, rootScope()),
        );
    }
    return null;
}

function atomicFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 15) {
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Init()), wordInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, wordInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 16) {
        inputs.append(wordInt32, readPassing);
        const target = new MachineTarget(new Atomic(new Load(acquire)), wordInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 17) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Store(release)), wordInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 18) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Exchange(sequential)), wordInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 19) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new CompareExchange(acquireRelease, acquire)), wordInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 20) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new FetchAdd(relaxed)), wordInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    return null;
}

function listFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 21) {
        inputs.append(listInt32, readPassing);
        const target = new MachineTarget(new ListAction(listLen), listInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 22) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(listPush), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 23) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(listInsert), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 24) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(listInt32, readPassing);
        const target = new MachineTarget(new ListAction(listAppend), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 25) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(listInt32, ownedPassing);
        const target = new MachineTarget(new ListAction(listAppendOwned), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 26) {
        inputs.append(listInt32, mutablePassing);
        const target = new MachineTarget(new ListAction(listPop), listInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, optionalInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 27) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(listRemove), listInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 28) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(listSwap), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 29) {
        inputs.append(listInt32, mutablePassing);
        const target = new MachineTarget(new ListAction(listClear), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 30) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(listReserve), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 31) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(int32Type, readPassing);
        const target = new MachineTarget(new ListAction(new Resize(null)), listInt32);
        return new MachineFixture(target, move(inputs), null);
    }
    return null;
}

function sliceFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 32) {
        inputs.append(listInt32, readPassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new SliceAction(slicePart), listInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, sliceInt32, readPassing, null, rootScope()),
        );
    }
    if (index === 33) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new SliceAction(slicePartToChange), listInt32);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, sliceInt32, mutablePassing, null, rootScope()),
        );
    }
    return null;
}

function scalarFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 34) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(scalarCharCode), charType);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 35) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(scalarCode8), charType);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint8Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 36) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(scalarCode16), charType);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint16Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 37) {
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ScalarUnit(scalarFromCode), uint32Type);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, charType, ownedPassing, null, rootScope()),
        );
    }
    return null;
}

export function machineFixture(index: uint32): MachineFixture | null {
    if (index < 10) {
        return storageFixture(index);
    }
    if (index < 15) {
        return interiorFixture(index);
    }
    if (index < 21) {
        return atomicFixture(index);
    }
    if (index < 32) {
        return listFixture(index);
    }
    if (index < 34) {
        return sliceFixture(index);
    }
    if (index < 38) {
        return scalarFixture(index);
    }
    let inputs = new ParameterList();
    if (index === 38) {
        inputs.append(textType, ownedPassing);
        const target = new MachineTarget(new ErrorAction(errorError), errorType);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, errorType, ownedPassing, null, rootScope()),
        );
    }
    if (index === 39) {
        inputs.append(foreignType, ownedPassing);
        const target = new MachineTarget(new ErrorAction(errorNativeError), errorType);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, errorType, ownedPassing, null, rootScope()),
        );
    }
    if (index === 40) {
        inputs.append(int32Type, mutablePassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ReplaceValue(int32Type), int32Type);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    return null;
}

export function validFixture(index: uint32): boolean {
    const example = machineFixture(index);
    if (example === null || !example.valid()) {
        return false;
    }
    const target = example.target;
    const carrier = fixtureCarrier(target.type);
    if (validMachineShape(target, carrier, 0) || validMachineShape(target, carrier, 6)) {
        return false;
    }
    if (is<ReplaceValue>(target.operation)) {
        return target.operation.view !== null && target.operation.view.same(int32Type);
    }
    return true;
}

export function validPair(success: uint32, failure: uint32): boolean {
    const op = new Atomic(new CompareExchange(new MemoryOrder(success), new MemoryOrder(failure)));
    return validMachineShape(new MachineTarget(op, wordInt32), fixtureCarrier(wordInt32), 3);
}

function word(action: Atomic, count: uint32): boolean {
    return validMachineShape(new MachineTarget(action, wordInt32), fixtureCarrier(wordInt32), count);
}

export function refuseMalformed(): boolean {
    if (word(new Atomic(new Init()), 2) || word(new Atomic(new Load(wordInt32)), 1)) {
        return false;
    }
    if (word(new Atomic(new Load(release)), 1) || word(new Atomic(new Store(acquire)), 2)) {
        return false;
    }
    if (word(new Atomic(new CompareExchange(sequential, wordInt32)), 3) || word(new Atomic(new Exchange(release)), 3)) {
        return false;
    }
    const add = new Atomic(new FetchAdd(relaxed));
    if (validWord(add, kindBoolean, false) || validWord(add, kindString, false)) {
        return false;
    }
    if (validMachineShape(new MachineTarget(add, cellInt32), fixtureCarrier(cellInt32), 2)) {
        return false;
    }
    const clone = new Id<InstanceKey>(1);
    if (validMachineShape(new MachineTarget(new ListAction(listLen), listInt32), null, 3)) {
        return false;
    }
    if (!validMachineShape(new MachineTarget(new ListAction(new Resize(clone)), listInt32), null, 3)) {
        return false;
    }
    const part = new MachineTarget(new SliceAction(slicePart), listInt32);
    return validMachineShape(part, null, 1) && validMachineShape(part, null, 2) && !validMachineShape(part, null, 4);
}

export function validDriverAndConditions(): boolean {
    const driver = fixtureDriver();
    const type = driver.executor;
    if (type === null || !type.same(foreignType)) {
        return false;
    }
    if (!validDriverIds(driver, 1, 2, 14) || validDriverIds(driver, 0, 2, 14)) {
        return false;
    }
    if (validDriverIds(driver, 1, 1, 14) || validDriverIds(driver, 1, 2, 13)) {
        return false;
    }
    if (!validDriverIds(noDriver, 0, 0, 0)) {
        return false;
    }
    return (
        validEvidence(new Unknown()) &&
        validEvidence(new None()) &&
        validEvidence(new Required()) &&
        validEvidence(new Stated(new AboveMinimum())) &&
        validEvidence(new Stated(new Residual("no overlap"))) &&
        !validEvidence(new Stated(new Residual("")))
    );
}
