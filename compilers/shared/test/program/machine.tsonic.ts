import { Id } from "../../src/base/identity/id.js";
import { IdList } from "../../src/base/identity/list.js";
import {
    MachineTarget,
    ReplaceValue,
    validMachineShape,
    validWord,
    Storage,
    Allocate,
    Capacity,
    Put,
    Read,
    Edit,
    Take,
    End,
    Transfer,
    Slide,
    Free,
    Interior,
    Enclose,
    Open,
    Exclusive,
    Access,
    Inspect,
    Atomic,
    Init,
    Load,
    Store,
    Exchange,
    CompareExchange,
    FetchAdd,
    ListAction,
    Len,
    Push,
    Insert,
    Append,
    AppendOwned,
    Pop,
    Remove,
    Swap,
    Clear,
    Reserve,
    Resize,
    SliceAction,
    Part,
    PartToChange,
    ScalarUnit,
    CharCode,
    Code8,
    Code16,
    FromCode,
    ErrorAction,
    Error,
    NativeError,
} from "../../src/core/operations/machine.js";
import type { ExternalKey, InstanceKey } from "../../src/core/storage/key.js";
import { rootScope } from "../../src/core/storage/marks.js";
import { Slot, temporarySlot } from "../../src/core/storage/slot.js";
import { is, move, type owned, type uint32 } from "../../src/platform/core.js";
import { Driver, validDriverIds } from "../../src/program/rows/driver.js";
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
import { Block, Carrier, UnsafeCell, Word } from "../../src/types/rows/carrier.js";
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
    if (storage === null || !is<Block>(storage.kind) || !storage.element.same(item)) {
        return false;
    }
    if (interior === null || !is<UnsafeCell>(interior.kind) || !interior.element.same(item)) {
        return false;
    }
    if (atomic === null || !is<Word>(atomic.kind) || !atomic.element.same(item)) {
        return false;
    }
    let nested = new IdList<TypeRow>();
    nested.append(cell);
    const container = types.library(kindBlock, nested);
    const shape = types.carrier(container);
    return (
        shape !== null && is<Block>(shape.kind) && shape.element.same(cell) && types.argument(container, 0).same(cell)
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
        return new Carrier(new Block(), int32Type);
    }
    if (type.same(cellInt32)) {
        return new Carrier(new UnsafeCell(), int32Type);
    }
    if (type.same(wordInt32)) {
        return new Carrier(new Word(), int32Type);
    }
    return null;
}

export function fixtureDriver(): Driver {
    return new Driver(
        new Id<InstanceKey>(0),
        foreignType,
        new Id<ExternalKey>(0),
        new Id<ExternalKey>(1),
        new Id<ExternalKey>(2),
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

export function machineFixture(index: uint32): MachineFixture | null {
    let inputs = new ParameterList();
    if (index === 0) {
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Allocate()), blockInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, blockInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 1) {
        inputs.append(blockInt32, readPassing);
        const target = new MachineTarget(new Storage(new Capacity()), blockInt32, null);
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
        const target = new MachineTarget(new Storage(new Put()), blockInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 3) {
        inputs.append(blockInt32, readPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Read()), blockInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, readPassing, null, rootScope()),
        );
    }
    if (index === 4) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Edit()), blockInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 5) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Take()), blockInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 6) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new End()), blockInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 7) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Transfer()), blockInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 8) {
        inputs.append(blockInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new Storage(new Slide()), blockInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 9) {
        inputs.append(blockInt32, ownedPassing);
        const target = new MachineTarget(new Storage(new Free()), blockInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 10) {
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Interior(new Enclose()), cellInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, cellInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 11) {
        inputs.append(cellInt32, ownedPassing);
        const target = new MachineTarget(new Interior(new Open()), cellInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 12) {
        inputs.append(cellInt32, mutablePassing);
        const target = new MachineTarget(new Interior(new Exclusive()), cellInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 13) {
        inputs.append(cellInt32, readPassing);
        const target = new MachineTarget(new Interior(new Access()), cellInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, mutablePassing, null, rootScope()),
        );
    }
    if (index === 14) {
        inputs.append(cellInt32, readPassing);
        const target = new MachineTarget(new Interior(new Inspect()), cellInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, readPassing, null, rootScope()),
        );
    }
    if (index === 15) {
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Init(), null, null), wordInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, wordInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 16) {
        inputs.append(wordInt32, readPassing);
        const target = new MachineTarget(new Atomic(new Load(), acquire, null), wordInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 17) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Store(), release, null), wordInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 18) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new Exchange(), sequential, null), wordInt32, null);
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
        const target = new MachineTarget(new Atomic(new CompareExchange(), acquireRelease, acquire), wordInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 20) {
        inputs.append(wordInt32, readPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new Atomic(new FetchAdd(), relaxed, null), wordInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, int32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 21) {
        inputs.append(listInt32, readPassing);
        const target = new MachineTarget(new ListAction(new Len(), null), listInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 22) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(new Push(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 23) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(new Insert(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 24) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(listInt32, readPassing);
        const target = new MachineTarget(new ListAction(new Append(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 25) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(listInt32, ownedPassing);
        const target = new MachineTarget(new ListAction(new AppendOwned(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 26) {
        inputs.append(listInt32, mutablePassing);
        const target = new MachineTarget(new ListAction(new Pop(), null), listInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, optionalInt32, ownedPassing, null, rootScope()),
        );
    }
    if (index === 27) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(new Remove(), null), listInt32, null);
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
        const target = new MachineTarget(new ListAction(new Swap(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 29) {
        inputs.append(listInt32, mutablePassing);
        const target = new MachineTarget(new ListAction(new Clear(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 30) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ListAction(new Reserve(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 31) {
        inputs.append(listInt32, mutablePassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(int32Type, readPassing);
        const target = new MachineTarget(new ListAction(new Resize(), null), listInt32, null);
        return new MachineFixture(target, move(inputs), null);
    }
    if (index === 32) {
        inputs.append(listInt32, readPassing);
        inputs.append(uint32Type, ownedPassing);
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new SliceAction(new Part()), listInt32, null);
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
        const target = new MachineTarget(new SliceAction(new PartToChange()), listInt32, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, sliceInt32, mutablePassing, null, rootScope()),
        );
    }
    if (index === 34) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(new CharCode()), charType, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint32Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 35) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(new Code8()), charType, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint8Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 36) {
        inputs.append(charType, readPassing);
        const target = new MachineTarget(new ScalarUnit(new Code16()), charType, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, uint16Type, ownedPassing, null, rootScope()),
        );
    }
    if (index === 37) {
        inputs.append(uint32Type, ownedPassing);
        const target = new MachineTarget(new ScalarUnit(new FromCode()), uint32Type, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, charType, ownedPassing, null, rootScope()),
        );
    }
    if (index === 38) {
        inputs.append(textType, ownedPassing);
        const target = new MachineTarget(new ErrorAction(new Error()), errorType, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, errorType, ownedPassing, null, rootScope()),
        );
    }
    if (index === 39) {
        inputs.append(foreignType, ownedPassing);
        const target = new MachineTarget(new ErrorAction(new NativeError()), errorType, null);
        return new MachineFixture(
            target,
            move(inputs),
            new Slot(temporarySlot, errorType, ownedPassing, null, rootScope()),
        );
    }
    if (index === 40) {
        inputs.append(int32Type, mutablePassing);
        inputs.append(int32Type, ownedPassing);
        const target = new MachineTarget(new ReplaceValue(), int32Type, int32Type);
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
    const wrong = new MachineTarget(target.operation, target.type, uint32Type);
    if (!is<ReplaceValue>(target.operation) && validMachineShape(wrong, carrier, example.inputs.types().count())) {
        return false;
    }
    return true;
}

export function validPair(success: uint32, failure: uint32): boolean {
    const op = new Atomic(new CompareExchange(), new MemoryOrder(success), new MemoryOrder(failure));
    return validMachineShape(new MachineTarget(op, wordInt32, null), fixtureCarrier(wordInt32), 3);
}

function word(action: Atomic, count: uint32): boolean {
    return validMachineShape(new MachineTarget(action, wordInt32, null), fixtureCarrier(wordInt32), count);
}

export function refuseMalformed(): boolean {
    if (word(new Atomic(new Init(), relaxed, null), 1) || word(new Atomic(new Load(), null, null), 1)) {
        return false;
    }
    if (word(new Atomic(new Load(), release, null), 1) || word(new Atomic(new Store(), acquire, null), 2)) {
        return false;
    }
    if (
        word(new Atomic(new CompareExchange(), sequential, null), 3) ||
        word(new Atomic(new Exchange(), release, relaxed), 2)
    ) {
        return false;
    }
    const add = new Atomic(new FetchAdd(), relaxed, null);
    if (validWord(add, kindBoolean, false) || validWord(add, kindString, false)) {
        return false;
    }
    if (validMachineShape(new MachineTarget(add, cellInt32, null), fixtureCarrier(cellInt32), 2)) {
        return false;
    }
    const clone = new Id<InstanceKey>(1);
    if (validMachineShape(new MachineTarget(new ListAction(new Len(), clone), listInt32, null), null, 1)) {
        return false;
    }
    if (!validMachineShape(new MachineTarget(new ListAction(new Resize(), clone), listInt32, null), null, 3)) {
        return false;
    }
    const part = new MachineTarget(new SliceAction(new Part()), listInt32, null);
    return validMachineShape(part, null, 1) && validMachineShape(part, null, 2) && !validMachineShape(part, null, 4);
}

export function validDriverAndConditions(): boolean {
    const driver = fixtureDriver();
    const type = driver.executor;
    if (type === null || !type.same(foreignType)) {
        return false;
    }
    if (!validDriverIds(driver, 1, 3, 14) || validDriverIds(driver, 0, 3, 14)) {
        return false;
    }
    if (validDriverIds(driver, 1, 2, 14) || validDriverIds(driver, 1, 3, 13)) {
        return false;
    }
    if (!validDriverIds(new Driver(null, null, null, null, null), 0, 0, 0)) {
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
