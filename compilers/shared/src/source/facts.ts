import { AboveMinimum, type Condition, None, Required, Residual, Stated, validEvidence } from "./conditions.js";
// What a target or the author of a native file states about one declaration. The names here are those of the interface.
import { numberEnd } from "../base/text/digits.js";
import { SourceText } from "../platform/text.js";
import { move, type owned, type ImplicitlyCopyable, is, type uint32 } from "../platform/core.js";
import { findUnits, sliceUnits, unitLength, validLabel } from "../platform/strings.js";

// Separate location keys for writable loans, writable slices and shared loans of interior storage.
export class NativeSlots implements ImplicitlyCopyable {
    readonly mutable: boolean;
    readonly slice: boolean;
    readonly interior: boolean;
    readonly valueReceiver: boolean;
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
        return this.valueReceiver && category.same(categoryValue) && !roleSimdPacked.same(runtime);
    }
}

// Replacing a location also invalidates facts about its contents.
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
        return this.name === name;
    }
    changes(): boolean {
        return this.modifies;
    }
    whole(): boolean {
        return this.replaces;
    }
}

export type { Write };
export const writesNothing = new Write("none", false, false);
export const writesContents = new Write("contents", true, false);
export const writesWhole = new Write("replace", true, true);

function writeNamed(name: string): Write | null {
    if (writesNothing.called(name)) {
        return writesNothing;
    }
    if (writesContents.called(name)) {
        return writesContents;
    }
    return writesWhole.called(name) ? writesWhole : null;
}

export class Subject implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        return this.name === name;
    }
    same(other: Subject): boolean {
        return this.name === other.name;
    }
}

export const subjectWhole = new Subject("whole");
export const subjectReceiver = new Subject("receiver");
export const subjectInput = new Subject("input");
// A type parameter.
export const subjectType = new Subject("type");
// An input of a function that the operation gives.
export const subjectResult = new Subject("result");

// Null for a subject about which nothing can be stated yet.
export function subjectNamed(name: string): Subject | null {
    if (subjectWhole.called(name)) {
        return subjectWhole;
    }
    if (subjectReceiver.called(name)) {
        return subjectReceiver;
    }
    if (subjectInput.called(name)) {
        return subjectInput;
    }
    if (subjectType.called(name)) {
        return subjectType;
    }
    return subjectResult.called(name) ? subjectResult : null;
}

export class Fails implements ImplicitlyCopyable {
    readonly name: string;
    readonly possible: boolean;

    constructor(name: owned<string>, possible: boolean) {
        this.name = name;
        this.possible = possible;
    }
}

export class Ends implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        this.possible = possible;
    }
}

export class Reenters implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        this.possible = possible;
    }
}

export class Keeps implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        this.possible = possible;
    }
}

// The loan of an input ends with the call, or is a part of the result.
export class Escapes implements ImplicitlyCopyable {
    readonly result: boolean;
    constructor(result: boolean) {
        this.result = result;
    }
}

// What happens to an error of a function that is passed.
export class Accepts implements ImplicitlyCopyable {
    readonly errors: boolean;
    // The error comes out of this operation.
    readonly passes: boolean;

    readonly kernel: boolean;

    constructor(errors: boolean, passes: boolean, kernel: boolean) {
        this.kernel = kernel;
        this.errors = errors;
        this.passes = passes;
    }
}

export class Writes implements ImplicitlyCopyable {
    readonly success: Write;
    readonly error: Write;

    constructor(success: Write, error: Write) {
        this.success = success;
        this.error = error;
    }
}

// When and where a function that is passed is called. A place has one row for each time, or only the row `calledNever`.
export class CallTime implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        return this.name === name;
    }
    same(other: CallTime): boolean {
        return this.name === other.name;
    }
}

export const calledNever = new CallTime("never");
export const calledDuring = new CallTime("during");
export const calledLater = new CallTime("later");
export const calledRepeated = new CallTime("repeated");
export const calledForeign = new CallTime("foreign");
export const calledOverlapping = new CallTime("overlapping");

export function callTimeNamed(name: string): CallTime | null {
    if (calledNever.called(name)) {
        return calledNever;
    }
    if (calledDuring.called(name)) {
        return calledDuring;
    }
    if (calledLater.called(name)) {
        return calledLater;
    }
    if (calledRepeated.called(name)) {
        return calledRepeated;
    }
    if (calledForeign.called(name)) {
        return calledForeign;
    }
    return calledOverlapping.called(name) ? calledOverlapping : null;
}

export class Requires implements ImplicitlyCopyable {
    readonly evidence: None | Required | Stated;

    constructor(evidence: None | Required | Stated) {
        this.evidence = evidence;
    }

    // A direct raw call has an unchecked premise even if the reader supplied no prose.
    premise(): Condition {
        const evidence = this.evidence;
        if (is<Required>(evidence)) {
            return new Residual("Check the native preconditions");
        }
        return is<Stated>(evidence) ? evidence.condition : null;
    }
}

export class AnyThread implements ImplicitlyCopyable {}
export class ProgramThread implements ImplicitlyCopyable {}

export class InputThread implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }
}

export type ThreadFact = AnyThread | ProgramThread | InputThread;

// What a class of a library is. The rules are in the design of the descriptions.
export class Category implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    called(name: string): boolean {
        return this.name === name;
    }
    same(other: Category): boolean {
        return this.name === other.name;
    }
}

export const categoryValue = new Category("value");
export const categoryOwner = new Category("owner");
export const categoryHandle = new Category("handle");

function categoryNamed(name: string): Category | null {
    if (categoryValue.called(name)) {
        return categoryValue;
    }
    if (categoryOwner.called(name)) {
        return categoryOwner;
    }
    return categoryHandle.called(name) ? categoryHandle : null;
}

// Every copy of the handle names the same object.
export class Identity implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        this.possible = possible;
    }
}

// The platform supplies total native equality of two values of this exact type.
export class Equality implements ImplicitlyCopyable {
    readonly possible: boolean;
    constructor(possible: boolean) {
        this.possible = possible;
    }
}

// Whether it can go to another thread, or be read there. Null if this depends on a type parameter.
export class Crossing implements ImplicitlyCopyable {
    readonly sends: boolean;
    readonly possible: boolean | null;

    constructor(sends: boolean, possible: boolean | null) {
        this.sends = sends;
        this.possible = possible;
    }
}

// Who ends a value of an owner: the platform, or the program with an operation that takes it.
export class Released implements ImplicitlyCopyable {
    readonly finish: boolean;
    constructor(finish: boolean) {
        this.finish = finish;
    }
}

// Which types a type parameter can be: every one, or only what the platform can copy too.
export class Takes implements ImplicitlyCopyable {
    readonly any: boolean;
    constructor(any: boolean) {
        this.any = any;
    }
}

// Evidence for one type argument that has no visible field.
class HiddenStorage implements ImplicitlyCopyable {
    private readonly label: string;
    constructor(label: string) {
        this.label = label;
    }
    present(): boolean {
        return !this.same(argumentAbsent);
    }
    holds(): boolean {
        return this.stored() || this.pending();
    }
    stored(): boolean {
        return this.same(argumentStored);
    }
    pending(): boolean {
        return this.same(argumentPending);
    }
    same(other: HiddenStorage): boolean {
        return this.label === other.label;
    }
}

export type { HiddenStorage };

const argumentStored = new HiddenStorage("Stored");
const argumentPending = new HiddenStorage("Pending");
const argumentExposed = new HiddenStorage("Exposed");
const argumentAbsent = new HiddenStorage("Absent");

// Only a type head supplied by the platform reader can carry this evidence.
export class NativeError implements ImplicitlyCopyable {
    constructor() {}
}

export type ClassFact = Category | Identity | Equality | Crossing | Released | NativeError;

// One of the values that an input can have. An input without such a row takes every value.
export class AllowedText implements ImplicitlyCopyable {
    readonly text: string;
    constructor(text: owned<string>) {
        this.text = text;
    }
}

export class AllowedNumber implements ImplicitlyCopyable {
    readonly value: string;
    private constructor(value: owned<string>) {
        this.value = value;
    }

    static read(value: string): AllowedNumber | null {
        const text = new SourceText(value, 0);
        const begin: uint32 = text.hasScalar(0, 0x2d) ? 1 : 0;
        const end = numberEnd(text, begin, true);
        if (end === null || end !== text.length) {
            return null;
        }
        if (text.hasScalar(begin, 0x30)) {
            const next = text.scalarAt(begin + 1);
            if (next !== null && next >= 0x30 && next <= 0x39) {
                return null;
            }
        }
        return new AllowedNumber(value);
    }
}

export class AllowedTruth implements ImplicitlyCopyable {
    readonly value: boolean;
    constructor(value: boolean) {
        this.value = value;
    }
}

export type AllowedValue = AllowedText | AllowedNumber | AllowedTruth;

// A declared operation or type can request one of the runtime's checked contracts.
class RuntimeRole implements ImplicitlyCopyable {
    readonly key: string;
    readonly type: boolean;

    constructor(key: string, type: boolean) {
        this.key = key;
        this.type = type;
    }

    same(other: RuntimeRole | null): boolean {
        return other !== null && this.key === other.key;
    }

    static named(key: string): RuntimeRole | null {
        if (key === roleGpuAt.key) {
            return roleGpuAt;
        }
        if (key === rolePointer.key) {
            return rolePointer;
        }
        if (key === roleSimdPacked.key) {
            return roleSimdPacked;
        }
        if (key === roleGpuLaunch.key) {
            return roleGpuLaunch;
        }
        if (key === roleTargetLinux.key) {
            return roleTargetLinux;
        }
        if (key === roleTaskBackground.key) {
            return roleTaskBackground;
        }
        if (key === roleTaskSuspend.key) {
            return roleTaskSuspend;
        }
        if (key === roleFailureHost.key) {
            return roleFailureHost;
        }
        if (key === roleFailureClaim.key) {
            return roleFailureClaim;
        }
        if (key === roleMemoryList.key) {
            return roleMemoryList;
        }
        if (key === roleMemoryArray.key) {
            return roleMemoryArray;
        }
        if (key === rolePointerAddress.key) {
            return rolePointerAddress;
        }
        if (key === rolePointerCopyPrefix.key) {
            return rolePointerCopyPrefix;
        }
        if (key === rolePointerCast.key) {
            return rolePointerCast;
        }
        if (key === rolePointerRead.key) {
            return rolePointerRead;
        }
        if (key === rolePointerWrite.key) {
            return rolePointerWrite;
        }
        if (key === rolePointerOffset.key) {
            return rolePointerOffset;
        }
        if (key === roleSimdPack.key) {
            return roleSimdPack;
        }
        if (key === roleSimdLanes.key) {
            return roleSimdLanes;
        }
        if (key === roleSimdLoad.key) {
            return roleSimdLoad;
        }
        if (key === roleSimdStore.key) {
            return roleSimdStore;
        }
        if (key === roleSimdGather.key) {
            return roleSimdGather;
        }
        return null;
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
        this.name = name;
        this.value = value;
    }
}

// A symbol is a C identifier. An archive key is a label local to its declaring package.
function symbolName(text: SourceText): boolean {
    for (let index: uint32 = 0; index < text.length; index += 1) {
        const c = text.scalarAt(index);
        if (
            c === null ||
            !(c === 95 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (index !== 0 && c >= 48 && c <= 57))
        ) {
            return false;
        }
    }
    return text.length !== 0;
}

export class ByteCount implements ImplicitlyCopyable {
    readonly position: uint32;
    constructor(position: uint32) {
        this.position = position;
    }

    static read(text: SourceText): ByteCount | null {
        if (text.length === 0 || (text.length > 1 && text.hasScalar(0, 48))) {
            return null;
        }
        let slot: uint32 = 0;
        for (let i: uint32 = 0; i < text.length; i += 1) {
            const c = text.scalarAt(i);
            if (c === null || c < 48 || c > 57 || slot > 429496729 || (slot === 429496729 && c > 53)) {
                return null;
            }
            slot = slot * 10 + (c - 48);
        }
        return new ByteCount(slot);
    }
}

export class BoundedInput implements ImplicitlyCopyable {
    private readonly name: string;
    constructor(name: string) {
        this.name = name;
    }
    same(other: BoundedInput): boolean {
        return this.name === other.name;
    }
}

export const boundFresh = new BoundedInput("fresh");
export const boundReceiver = new BoundedInput("receiver");

export class NoResultCalls implements ImplicitlyCopyable {}
export class CallerExecutor implements ImplicitlyCopyable {}

// A callback whose caller supplies its execution context.
export class CallbackExecutor implements ImplicitlyCopyable {
    readonly fresh: boolean;
    // Null for entry or worker. A retained local action can have an owner executor or none.
    readonly owner: boolean | null;
    constructor(fresh: boolean, owner: boolean | null) {
        this.fresh = fresh;
        this.owner = owner;
    }
}

// A reader-supplied static value of its declaring type.
export class FixedValue implements ImplicitlyCopyable {}

// A native operation or type states its device properties independently of its name.
export class DeviceFact implements ImplicitlyCopyable {
    readonly name: string;
    readonly value: string;

    constructor(name: owned<string>, value: owned<string>) {
        this.name = name;
        this.value = value;
    }

    forType(): boolean {
        return this.name === "device" || this.name === "encoded" || this.name === "deviceFeature";
    }
    forOperation(): boolean {
        return this.name !== "encoded";
    }
}

class AttributePlace implements ImplicitlyCopyable {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }
    same(other: AttributePlace): boolean {
        return this.name === other.name;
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

function destination(value: string): AttributePlace | null {
    if (value === attrFunction.name) {
        return attrFunction;
    }
    if (value === attrClass.name) {
        return attrClass;
    }
    if (value === attrRecord.name) {
        return attrRecord;
    }
    if (value === attrMethod.name) {
        return attrMethod;
    }
    if (value === attrField.name) {
        return attrField;
    }
    if (value === attrConstructor.name) {
        return attrConstructor;
    }
    return value === attrParameter.name ? attrParameter : null;
}

export class MarkerFact implements ImplicitlyCopyable {
    readonly key: string;
    readonly value: string;
    readonly field: string;
    readonly place: AttributePlace | null;

    constructor(key: owned<string>, value: owned<string>, field: owned<string>) {
        this.key = key;
        this.value = value;
        this.field = field;
        this.place = key === "markerSite" ? destination(value) : null;
    }
}

function markerFact(name: string, value: string): MarkerFact | null {
    if (name === "markerRepeatable") {
        return truthNamed(value) === null ? null : new MarkerFact(name, value, "");
    }
    if (name === "markerSite") {
        return destination(value) === null ? null : new MarkerFact(name, value, "");
    }
    const colon = findUnits(value, ":", 0);
    if (colon === null || colon === 0) {
        return null;
    }
    const field = sliceUnits(value, 0, colon);
    // The suffix is a type name from the input protocol. Reject unknown spellings at admission.
    const typeName = sliceUnits(value, colon + 1, unitLength(value));
    if (field === null || typeName === null || !validLabel(field)) {
        return null;
    }
    if (
        typeName === "string" ||
        typeName === "boolean" ||
        typeName === "int8" ||
        typeName === "int16" ||
        typeName === "int32" ||
        typeName === "int64" ||
        typeName === "int128" ||
        typeName === "uint8" ||
        typeName === "uint16" ||
        typeName === "uint32" ||
        typeName === "uint64" ||
        typeName === "uint128" ||
        typeName === "float16" ||
        typeName === "bfloat16" ||
        typeName === "float32" ||
        typeName === "float64"
    ) {
        return new MarkerFact(name, typeName, field);
    }
    return null;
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
    return is<ClassFact>(fact);
}

// `position` counts the inputs, or the places of the result, and is 0 for the whole and the receiver.
export class Statement implements ImplicitlyCopyable {
    readonly subject: Subject;
    readonly position: uint32;
    readonly fact: Fact;

    constructor(subject: Subject, position: uint32, fact: owned<Fact>) {
        this.subject = subject;
        this.position = position;
        this.fact = move(fact);
    }
}

function truthNamed(value: string): boolean | null {
    if (value === "yes") {
        return true;
    }
    return value === "no" ? false : null;
}

// Whether this can be stated about the subject.
export function fits(subject: Subject, fact: Fact): boolean {
    if (is<BoundedInput | CallbackExecutor>(fact)) {
        return subject.same(subjectInput);
    }
    if (is<ForeignFact | RuntimeRole | CallerExecutor | NoResultCalls | FixedValue | DeviceFact | MarkerFact>(fact)) {
        return subject.same(subjectWhole);
    }
    if (is<Accepts>(fact) && fact.kernel) {
        return subject.same(subjectInput);
    }
    if (is<Accepts | CallTime>(fact)) {
        return subject.same(subjectInput) || subject.same(subjectResult);
    }
    if (subject.same(subjectType)) {
        return is<Takes | HiddenStorage>(fact);
    }
    if (is<Takes | HiddenStorage>(fact)) {
        return false;
    }
    if (subject.same(subjectResult)) {
        return false;
    }
    if (is<Requires>(fact)) {
        return true;
    }
    if (ofClass(fact)) {
        return subject.same(subjectWhole);
    }
    if (is<Escapes | Writes>(fact)) {
        return !subject.same(subjectWhole);
    }
    return subject.same(
        is<Fails | Ends | Reenters | AnyThread | ProgramThread | InputThread>(fact) ? subjectWhole : subjectInput,
    );
}

function acceptsNamed(value: string): Accepts | null {
    if (value === "kernel") {
        return new Accepts(false, false, true);
    }
    if (value === "native") {
        return new Accepts(true, false, false);
    }
    if (value === "passes") {
        return new Accepts(true, true, false);
    }
    return value === "no" ? new Accepts(false, false, false) : null;
}

// The facts with one closed value. Null for a name or a value that is not known.
export function factNamed(name: string, value: string): Fact | null {
    if (name === "region") {
        return value === "fresh" ? boundFresh : value === "receiver" ? boundReceiver : null;
    }
    if (name === "foreignSymbol") {
        return symbolName(new SourceText(value, 0)) ? new ForeignFact(name, value) : null;
    }
    if (name === "foreignArchive") {
        return validLabel(value) ? new ForeignFact(name, value) : null;
    }
    if (name === "byteCount") {
        return ByteCount.read(new SourceText(value, 0));
    }
    if (name === "nativeError") {
        return value === "yes" ? new NativeError() : null;
    }
    if (name === "runtime") {
        return RuntimeRole.named(value);
    }
    if (name === "executor") {
        if (value === "caller") {
            return new CallerExecutor();
        }
        if (value === "receiver" || value === "fresh") {
            return new CallbackExecutor(value === "fresh", null);
        }
        if (value === "owner" || value === "none") {
            return new CallbackExecutor(false, value === "owner");
        }
        return null;
    }
    if (name === "fixed") {
        return value === "yes" ? new FixedValue() : null;
    }
    if (name === "callsThroughResult") {
        return value === "none" ? new NoResultCalls() : null;
    }
    if (name === "markerSite" || name === "markerNamed" || name === "markerRepeatable") {
        return markerFact(name, value);
    }
    if (name === "device" || name === "encoded" || name === "devicePlace") {
        return truthNamed(value) === null ? null : new DeviceFact(name, value);
    }
    if (name === "deviceRole") {
        if (
            value === "read" ||
            value === "write" ||
            value === "cells" ||
            value === "shared" ||
            value === "atomic" ||
            value === "atomicBits" ||
            value === "has" ||
            value === "barrier" ||
            value === "uniform" ||
            value === "fail"
        ) {
            return new DeviceFact(name, value);
        }
        return null;
    }
    if (name === "deviceFeature") {
        return validLabel(value) ? new DeviceFact(name, value) : null;
    }
    if (name === "accepts") {
        return acceptsNamed(value);
    }
    if (name === "escapes") {
        return value === "result" ? new Escapes(true) : value === "no" ? new Escapes(false) : null;
    }
    if (name === "category") {
        return categoryNamed(value);
    }
    if (name === "release") {
        return value === "finish" ? new Released(true) : value === "platform" ? new Released(false) : null;
    }
    if (name === "storage") {
        if (value === "stored") {
            return argumentStored;
        }
        if (value === "pending") {
            return argumentPending;
        }
        if (value === "exposed") {
            return argumentExposed;
        }
        return value === "absent" ? argumentAbsent : null;
    }
    if (name === "takes") {
        return value === "any" ? new Takes(true) : value === "plain" ? new Takes(false) : null;
    }
    const possible = truthNamed(value);
    if (name === "sendable" || name === "shareable") {
        return possible === null && value !== "if" ? null : new Crossing(name === "sendable", possible);
    }
    if (possible === null) {
        return null;
    }
    if (name === "identity") {
        return new Identity(possible);
    }
    if (name === "equality") {
        return new Equality(possible);
    }
    if (name === "fails" || name === "failslater" || name === "failsclose") {
        return new Fails(name, possible);
    }
    if (name === "ends") {
        return new Ends(possible);
    }
    if (name === "reenters") {
        return new Reenters(possible);
    }
    return name === "keeps" ? new Keeps(possible) : null;
}

export function writesNamed(success: string, error: string): Writes | null {
    const first = writeNamed(success);
    const second = writeNamed(error);
    return first === null || second === null ? null : new Writes(first, second);
}

export function requiresNamed(condition: string, text: string | null): Requires | null {
    if (condition === "text") {
        if (text === null) {
            return null;
        }
        const stated = new Stated(new Residual(text));
        return validEvidence(stated) ? new Requires(stated) : null;
    }
    if (text !== null) {
        return null;
    }
    if (condition === "nothing") {
        return new Requires(new None());
    }
    return condition === "minimum" ? new Requires(new Stated(new AboveMinimum())) : null;
}

export function threadNamed(place: string, position: uint32): ThreadFact | null {
    if (place === "input") {
        return new InputThread(position);
    }
    if (position !== 0) {
        return null;
    }
    if (place === "any") {
        return new AnyThread();
    }
    return place === "program" ? new ProgramThread() : null;
}

// Two rows of one kind about one subject contradict each other or repeat themselves. Only values, conditions and the times of calls can be several.
export function sameKind(first: Fact, second: Fact): boolean {
    if (is<BoundedInput>(first)) {
        return is<BoundedInput>(second);
    }
    if (is<ForeignFact>(first)) {
        return is<ForeignFact>(second) && first.name === second.name;
    }
    if (is<ByteCount>(first)) {
        return is<ByteCount>(second);
    }
    if (is<RuntimeRole>(first)) {
        return is<RuntimeRole>(second);
    }
    if (is<FixedValue>(first)) {
        return is<FixedValue>(second);
    }
    if (is<NoResultCalls>(first)) {
        return is<NoResultCalls>(second);
    }
    if (is<CallerExecutor>(first)) {
        return is<CallerExecutor>(second);
    }
    if (is<CallbackExecutor>(first)) {
        return is<CallbackExecutor>(second);
    }
    if (is<MarkerFact>(first)) {
        if (!is<MarkerFact>(second) || first.key !== second.key) {
            return false;
        }
        return first.key === "markerSite" ? first.value === second.value : first.field === second.field;
    }
    if (is<DeviceFact>(first)) {
        return is<DeviceFact>(second) && first.name === second.name;
    }
    if (is<Fails>(first)) {
        return is<Fails>(second) && first.name === second.name;
    }
    if (is<Ends>(first)) {
        return is<Ends>(second);
    }
    if (is<Reenters>(first)) {
        return is<Reenters>(second);
    }
    if (is<Keeps>(first)) {
        return is<Keeps>(second);
    }
    if (is<Escapes>(first)) {
        return is<Escapes>(second);
    }
    if (is<Accepts>(first)) {
        return is<Accepts>(second);
    }
    if (is<Writes>(first)) {
        return is<Writes>(second);
    }
    if (is<CallTime>(first)) {
        return is<CallTime>(second) && (first.same(second) || first.same(calledNever) || second.same(calledNever));
    }
    if (is<Requires>(first)) {
        return is<Requires>(second);
    }
    if (is<AnyThread | ProgramThread | InputThread>(first)) {
        return is<AnyThread | ProgramThread | InputThread>(second);
    }
    if (is<NativeError>(first)) {
        return is<NativeError>(second);
    }
    if (is<Category>(first)) {
        return is<Category>(second);
    }
    if (is<Identity>(first)) {
        return is<Identity>(second);
    }
    if (is<Equality>(first)) {
        return is<Equality>(second);
    }
    if (is<Crossing>(first)) {
        return is<Crossing>(second) && first.sends === second.sends;
    }
    if (is<Released>(first)) {
        return is<Released>(second);
    }
    if (is<HiddenStorage>(first)) {
        return is<HiddenStorage>(second);
    }
    if (is<Takes>(first)) {
        return is<Takes>(second);
    }
    if (is<AllowedText>(first)) {
        return is<AllowedText>(second) && first.text === second.text;
    }
    if (is<AllowedNumber>(first)) {
        return is<AllowedNumber>(second) && first.value === second.value;
    }
    return is<AllowedTruth>(second) && first.value === second.value;
}
