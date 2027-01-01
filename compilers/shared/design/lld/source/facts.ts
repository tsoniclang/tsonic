/** [lld]
 * Owns: `Fact` as a union, one class for each row of section 4, and the names of their values
 * Storage facts distinguish stored values, pending deliveries, type exposure alone and absence.
 * Excludes: careful values
 */

import { design } from "../design.js";
import { type Condition, None, Required, Stated } from "./conditions.js";
import { SourceText } from "../platform/text.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

// Separate location keys for writable loans, writable slices and shared loans of interior storage.
export class NativeSlots implements ImplicitlyCopyable {
    readonly mutable: boolean;
    readonly slice: boolean;
    readonly interior: boolean;
    readonly valueReceiver: boolean;
    /** [lld] The target can wait for a permitted AsyncSequence release. JavaScript sets this. Absent slots and immediate protocols never wait. */
    readonly waitsForAsyncEnd: boolean;

    constructor(
        mutable: boolean,
        slice: boolean,
        interior: boolean,
        valueReceiver: boolean,
        waitsForAsyncEnd: boolean,
    ) {
        this.mutable = mutable;
        this.slice = slice;
        this.interior = interior;
        this.valueReceiver = valueReceiver;
        this.waitsForAsyncEnd = waitsForAsyncEnd;
    }

    explicitReceiver(category: Category, runtime: RuntimeRole | null): boolean {
        design();
    }
}

class Write implements ImplicitlyCopyable {
    private readonly name: string;
    private readonly modifies: boolean;
    private readonly replaces: boolean;

    constructor(name: string, modifies: boolean, replaces: boolean) {
        this.name = name;
        this.modifies = modifies;
        this.replaces = replaces;
    }

    called(name: string): boolean {
        design();
    }
    changes(): boolean {
        design();
    }
    whole(): boolean {
        design();
    }
}

export type { Write };
export const writesNothing = new Write("none", false, false);
export const writesContents = new Write("contents", true, false);
export const writesWhole = new Write("replace", true, true);

export class Subject implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        design();
    }
    same(other: Subject): boolean {
        design();
    }
}

export const subjectWhole = new Subject("whole");
export const subjectReceiver = new Subject("receiver");
export const subjectInput = new Subject("input");
export const subjectType = new Subject("type");
export const subjectResult = new Subject("result");

export function subjectNamed(name: string): Subject | null {
    design();
}

export class Fails implements ImplicitlyCopyable {
    readonly name: string;
    readonly possible: boolean;

    constructor(name: owned<string>, possible: boolean) {
        design();
    }
}

export class Ends implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        design();
    }
}

export class Reenters implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        design();
    }
}

export class Keeps implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        design();
    }
}

export class Escapes implements ImplicitlyCopyable {
    readonly result: boolean;
    constructor(result: boolean) {
        design();
    }
}

export class Accepts implements ImplicitlyCopyable {
    readonly errors: boolean;
    readonly passes: boolean;

    readonly kernel: boolean;

    constructor(errors: boolean, passes: boolean, kernel: boolean) {
        design();
    }
}

export class Writes implements ImplicitlyCopyable {
    readonly success: Write;
    readonly error: Write;

    constructor(success: Write, error: Write) {
        design();
    }
}

export class CallTime implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        design();
    }
    same(other: CallTime): boolean {
        design();
    }
}

export const calledNever = new CallTime("never");
export const calledDuring = new CallTime("during");
export const calledLater = new CallTime("later");
export const calledRepeated = new CallTime("repeated");
export const calledForeign = new CallTime("foreign");
export const calledOverlapping = new CallTime("overlapping");

export function callTimeNamed(name: string): CallTime | null {
    design();
}

export class Requires implements ImplicitlyCopyable {
    readonly evidence: None | Required | Stated;

    constructor(evidence: None | Required | Stated) {
        design();
    }

    premise(): Condition {
        design();
    }
}

export class AnyThread implements ImplicitlyCopyable {}
export class ProgramThread implements ImplicitlyCopyable {}

export class InputThread implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }
}

export type ThreadFact = AnyThread | ProgramThread | InputThread;

export class Category implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        design();
    }
    same(other: Category): boolean {
        design();
    }
}

export const categoryValue = new Category("value");
export const categoryOwner = new Category("owner");
export const categoryHandle = new Category("handle");

export class Identity implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        design();
    }
}

export class Equality implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        design();
    }
}

export class Crossing implements ImplicitlyCopyable {
    readonly sends: boolean;
    readonly possible: boolean | null;

    constructor(sends: boolean, possible: boolean | null) {
        design();
    }
}

export class Released implements ImplicitlyCopyable {
    readonly finish: boolean;
    constructor(finish: boolean) {
        design();
    }
}

export class Takes implements ImplicitlyCopyable {
    readonly any: boolean;
    constructor(any: boolean) {
        design();
    }
}

class HiddenStorage implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    present(): boolean {
        design();
    }
    holds(): boolean {
        design();
    }
    stored(): boolean {
        design();
    }
    pending(): boolean {
        design();
    }
    same(other: HiddenStorage): boolean {
        design();
    }
}

export type { HiddenStorage };

const argumentStored = new HiddenStorage("Stored");
const argumentPending = new HiddenStorage("Pending");
const argumentExposed = new HiddenStorage("Exposed");
const argumentAbsent = new HiddenStorage("Absent");

export class NativeError implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type ClassFact = Category | Identity | Equality | Crossing | Released | NativeError;

export class AllowedText implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: owned<string>) {
        design();
    }
}

export class AllowedNumber implements ImplicitlyCopyable {
    readonly value: string;
    private constructor(value: owned<string>) {
        design();
    }

    static read(value: string): AllowedNumber | null {
        design();
    }
}

export class AllowedTruth implements ImplicitlyCopyable {
    readonly value: boolean;
    constructor(value: boolean) {
        design();
    }
}

export type AllowedValue = AllowedText | AllowedNumber | AllowedTruth;

class RuntimeRole implements ImplicitlyCopyable {
    readonly key: string;
    readonly type: boolean;

    constructor(key: string, type: boolean) {
        this.key = key;
        this.type = type;
    }

    same(other: RuntimeRole | null): boolean {
        design();
    }

    static named(key: string): RuntimeRole | null {
        design();
    }
}

export type { RuntimeRole };

export const roleGpuAt = new RuntimeRole("gpu.at", true);
export const rolePointer = new RuntimeRole("pointer.Pointer", true);
export const roleSimdPacked = new RuntimeRole("simd.Packed", true);
export const roleGpuLaunch = new RuntimeRole("gpu.launch", false);
export const roleTargetLinux = new RuntimeRole("target.linux", false);
export const roleTaskBackground = new RuntimeRole("task.background", false);
export const roleTaskSuspend = new RuntimeRole("task.suspend", false);
export const roleFailureHost = new RuntimeRole("failure.host", false);
export const roleFailureClaim = new RuntimeRole("failure.claim", false);
export const roleMemoryList = new RuntimeRole("memory.list", false);
export const roleMemoryArray = new RuntimeRole("memory.array", false);
export const rolePointerAddress = new RuntimeRole("pointer.address", false);
export const rolePointerCopyPrefix = new RuntimeRole("pointer.copyPrefix", false);
export const rolePointerCast = new RuntimeRole("pointer.cast", false);
export const rolePointerRead = new RuntimeRole("pointer.read", false);
export const rolePointerWrite = new RuntimeRole("pointer.write", false);
export const rolePointerOffset = new RuntimeRole("pointer.offset", false);
export const roleSimdPack = new RuntimeRole("simd.pack", false);
export const roleSimdLanes = new RuntimeRole("simd.lanes", false);
export const roleSimdLoad = new RuntimeRole("simd.load", false);
export const roleSimdStore = new RuntimeRole("simd.store", false);
export const roleSimdGather = new RuntimeRole("simd.gather", false);

export class ForeignFact implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string;
    constructor(name: owned<string>, value: owned<string>) {
        design();
    }
}

export class ByteCount implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        design();
    }

    static read(text: SourceText): ByteCount | null {
        design();
    }
}

export class BoundedInput implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    same(other: BoundedInput): boolean {
        design();
    }
}

export const boundFresh = new BoundedInput("fresh");
export const boundReceiver = new BoundedInput("receiver");

export class NoResultCalls implements ImplicitlyCopyable {}
export class CallerExecutor implements ImplicitlyCopyable {}

/** [lld] Fresh is a foreign worker. A local retirement can have an owner executor or none. */
export class CallbackExecutor implements ImplicitlyCopyable {
    readonly fresh: boolean;
    /** [lld] Null for entry or fresh, true for owner and false for none. */
    readonly owner: boolean | null;
    constructor(fresh: boolean, owner: boolean | null) {
        design();
    }
}

export class FixedValue implements ImplicitlyCopyable {}

export class DeviceFact implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string;

    constructor(name: owned<string>, value: owned<string>) {
        design();
    }

    forType(): boolean {
        design();
    }
    forOperation(): boolean {
        design();
    }
}

class AttributePlace implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: AttributePlace): boolean {
        design();
    }
}

export type { AttributePlace };
export const attrFunction = new AttributePlace("function");
export const attrClass = new AttributePlace("class");
export const attrRecord = new AttributePlace("record");
export const attrMethod = new AttributePlace("method");
export const attrField = new AttributePlace("field");
export const attrConstructor = new AttributePlace("constructor");
export const attrParameter = new AttributePlace("parameter");

export class MarkerFact implements ImplicitlyCopyable {
    readonly key: string;
    readonly value: string;
    readonly field: string;
    readonly place: AttributePlace | null;

    constructor(key: owned<string>, value: owned<string>, field: owned<string>) {
        design();
    }
}

export type Fact =
    | BoundedInput
    | ForeignFact
    | ByteCount
    | RuntimeRole
    | CallerExecutor
    | CallbackExecutor
    | NoResultCalls
    | FixedValue
    | MarkerFact
    | DeviceFact
    | Fails
    | Ends
    | Reenters
    | Keeps
    | Escapes
    | Accepts
    | Writes
    | CallTime
    | Requires
    | AnyThread
    | ProgramThread
    | InputThread
    | AllowedText
    | AllowedNumber
    | AllowedTruth
    | Takes
    | HiddenStorage
    | ClassFact;

export function ofClass(fact: Fact): boolean {
    design();
}

export class Statement implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    readonly fact: Fact;

    constructor(subject: Subject, position: uint32, fact: owned<Fact>) {
        design();
    }
}

export function fits(subject: Subject, fact: Fact): boolean {
    design();
}

export function factNamed(name: string, value: string): Fact | null {
    design();
}

export function writesNamed(success: string, error: string): Writes | null {
    design();
}

export function requiresNamed(condition: string, text: string | null): Requires | null {
    design();
}

export function threadNamed(place: string, position: uint32): ThreadFact | null {
    design();
}

export function sameKind(first: Fact, second: Fact): boolean {
    design();
}
