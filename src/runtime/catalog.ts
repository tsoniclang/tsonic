import type { ImplicitlyCopyable } from "@platform/core";

// A file of the runtime, and the ones that it imports. Those can need another one, which the file can import too.
class RuntimeFile implements ImplicitlyCopyable {
    readonly name: string;
    readonly needs: string | null;

    constructor(name: string, needs: string | null) {
        this.name = name;
        this.needs = needs;
    }
}

class RuntimeFunction implements ImplicitlyCopyable {
    readonly file: RuntimeFile;
    readonly name: string;

    constructor(file: RuntimeFile, name: string) {
        this.file = file;
        this.name = name;
    }
}

export type { RuntimeFile, RuntimeFunction };

const faultFile = new RuntimeFile("fault.mjs", null);
const roundFile = new RuntimeFile("round.mjs", null);
const wideFile = new RuntimeFile("wide.mjs", null);
const powerFile = new RuntimeFile("power.mjs", null);
const arrayFile = new RuntimeFile("array.mjs", null);
const releaseFile = new RuntimeFile("release.mjs", null);
const atomicFile = new RuntimeFile("atomic.mjs", null);
const blockFile = new RuntimeFile("block.mjs", null);
const placeFile = new RuntimeFile("place.mjs", null);
const bytesFile = new RuntimeFile("bytes.mjs", null);
const sliceFile = new RuntimeFile("slice.mjs", faultFile.name);
const textFile = new RuntimeFile("text.mjs", roundFile.name);
const libraryFile = new RuntimeFile("library.mjs", faultFile.name);
const suspensionFile = new RuntimeFile("suspension.mjs", libraryFile.name);
const iterableFile = new RuntimeFile("iterable.mjs", libraryFile.name);

// What a file needs that another one needs.
export function needsOf(name: string): string | null {
    return name === libraryFile.name ? libraryFile.needs : null;
}

const detail = new RuntimeFunction(faultFile, "failureDetail");
const claim = new RuntimeFunction(faultFile, "claimFailure");
const suspend = new RuntimeFunction(suspensionFile, "suspend");
const startBackground = new RuntimeFunction(libraryFile, "startBackground");
const uncaught = new RuntimeFunction(libraryFile, "uncaught");
const microtask = new RuntimeFunction(libraryFile, "microtask");

const copyLanes = new RuntimeFunction(arrayFile, "copyLanes");
const storeLanes = new RuntimeFunction(arrayFile, "storeLanes");
export const runtimeLoadLanes = new RuntimeFunction(arrayFile, "loadLanes");
export const runtimeGatherLanes = new RuntimeFunction(arrayFile, "gatherLanes");

// These operations allocate storage of the closed result shape.
export function allocatesResult(key: string): boolean {
    return key === "memory.list" || key === "memory.array" || key === "simd.load" || key === "simd.gather";
}

// The command and the emitter both use the checked operation key.
export function provided(key: string): RuntimeFunction | null {
    if (key === "simd.pack" || key === "simd.lanes") return copyLanes;
    if (key === "simd.store") return storeLanes;
    if (key === "failure.detail") return detail;
    if (key === "failure.claim") return claim;
    if (key === "task.suspend") return suspend;
    if (key === "task.background") return startBackground;
    if (key === "task.uncaught") return uncaught;
    if (key === "task.microtask") return microtask;
    return null;
}

export const runtimeInstallFailure = new RuntimeFunction(faultFile, "installFailure");
export const runtimeFailure = new RuntimeFunction(faultFile, "Failure");
export const runtimeDivisor = new RuntimeFunction(faultFile, "divisor");
export const runtimeOverflow = new RuntimeFunction(faultFile, "overflow");
export const runtimeShift = new RuntimeFunction(faultFile, "shift");
export const runtimeConversion = new RuntimeFunction(faultFile, "conversion");
export const runtimeBounds = new RuntimeFunction(faultFile, "bounds");
export const runtimeUncopied = new RuntimeFunction(faultFile, "uncopied");
export const runtimeRoundBFloat = new RuntimeFunction(roundFile, "roundBFloat");
export const runtimePackBFloat = new RuntimeFunction(roundFile, "packBFloat");
export const runtimeExpandBFloat = new RuntimeFunction(roundFile, "expandBFloat");
export const runtimeRound32 = new RuntimeFunction(roundFile, "round32");
export const runtimeRequire128 = new RuntimeFunction(wideFile, "require128");
export const runtimeLoad128 = new RuntimeFunction(wideFile, "load128");
export const runtimeStore128 = new RuntimeFunction(wideFile, "store128");
export const runtimePower = new RuntimeFunction(powerFile, "power");
export const runtimePowerWide = new RuntimeFunction(powerFile, "powerWide");
export const runtimeExactPower = new RuntimeFunction(powerFile, "exactPower");
export const runtimeExactPowerWide = new RuntimeFunction(powerFile, "exactPowerWide");
export const runtimeTypedArray = new RuntimeFunction(arrayFile, "typedArray");
export const runtimeListFrom = new RuntimeFunction(arrayFile, "listFrom");
export const runtimeChange = new RuntimeFunction(arrayFile, "change");
export const runtimeCutList = new RuntimeFunction(arrayFile, "cutList");
export const runtimeResizeList = new RuntimeFunction(arrayFile, "resizeList");
export const runtimeAppendAll = new RuntimeFunction(arrayFile, "appendAll");
export const runtimeGaps = new RuntimeFunction(arrayFile, "gaps");
export const runtimeLeaveOut = new RuntimeFunction(arrayFile, "leaveOut");
export const runtimeUnwind = new RuntimeFunction(releaseFile, "unwind");
export const runtimeUnwindClosure = new RuntimeFunction(releaseFile, "unwindClosure");
export const runtimeCreateAtomic = new RuntimeFunction(atomicFile, "createAtomic");
export const runtimeMakeBytes = new RuntimeFunction(bytesFile, "makeBytes");
export const runtimeAddByte = new RuntimeFunction(bytesFile, "addByte");
export const runtimePopByte = new RuntimeFunction(bytesFile, "popByte");
export const runtimeRemoveByte = new RuntimeFunction(bytesFile, "removeByte");
export const runtimeInsertByte = new RuntimeFunction(bytesFile, "insertByte");
export const runtimeAppendBytes = new RuntimeFunction(bytesFile, "appendBytes");
export const runtimeClearBytes = new RuntimeFunction(bytesFile, "clearBytes");
export const runtimeDropBytes = new RuntimeFunction(bytesFile, "dropBytes");
export const runtimeReserveBytes = new RuntimeFunction(bytesFile, "reserveBytes");
export const runtimeResizeBytes = new RuntimeFunction(bytesFile, "resizeBytes");
export const runtimeCopyPart = new RuntimeFunction(bytesFile, "copyPart");
export const runtimeBytesFrom = new RuntimeFunction(bytesFile, "bytesFrom");
export const runtimeCopyNumbers = new RuntimeFunction(bytesFile, "copyNumbers");
export const runtimeBytesOfNumbers = new RuntimeFunction(bytesFile, "bytesOfNumbers");
export const runtimePlainBytes = new RuntimeFunction(bytesFile, "plainBytes");
export const runtimeTakeBytes = new RuntimeFunction(bytesFile, "takeBytes");
export const runtimeViewOf = new RuntimeFunction(bytesFile, "viewOf");
export const runtimePartOf = new RuntimeFunction(sliceFile, "partOf");
export const runtimeCheckPart = new RuntimeFunction(sliceFile, "checkPart");
export const runtimeExchange = new RuntimeFunction(sliceFile, "exchange");
export const runtimeElementsOf = new RuntimeFunction(sliceFile, "elementsOf");
export const runtimeShowDouble = new RuntimeFunction(textFile, "showDouble");
export const runtimeShowHalf = new RuntimeFunction(textFile, "showHalf");
export const runtimeShowBFloat = new RuntimeFunction(textFile, "showBFloat");
export const runtimeShowSingle = new RuntimeFunction(textFile, "showSingle");
export const runtimeTextFrom = new RuntimeFunction(libraryFile, "textFrom");
export const runtimeErrorFrom = new RuntimeFunction(libraryFile, "errorFrom");
export const runtimeKeepRelease = new RuntimeFunction(libraryFile, "keepRelease");
export const runtimeBackground = new RuntimeFunction(libraryFile, "background");
export const runtimeObserved = new RuntimeFunction(libraryFile, "observed");
export const runtimeAbandon = new RuntimeFunction(libraryFile, "abandon");
export const runtimeReturnIterator = new RuntimeFunction(libraryFile, "returnIterator");
export const runtimeGuardInputs = new RuntimeFunction(iterableFile, "guardInputs");
export const runtimeAsyncItems = new RuntimeFunction(iterableFile, "asyncItems");
export const runtimeItemsOf = new RuntimeFunction(iterableFile, "itemsOf");

// A typed machine action selects its helper while the writer runs.
export const machineAllocate = new RuntimeFunction(blockFile, "allocate");
export const machineCapacity = new RuntimeFunction(blockFile, "capacity");
export const machinePut = new RuntimeFunction(blockFile, "put");
export const machineProject = new RuntimeFunction(blockFile, "project");
export const machineTake = new RuntimeFunction(blockFile, "take");
export const machineEnd = new RuntimeFunction(blockFile, "end");
export const machineTransfer = new RuntimeFunction(blockFile, "transfer");
export const machineSlide = new RuntimeFunction(blockFile, "slide");
export const machineFree = new RuntimeFunction(blockFile, "free");
export const machineInline = new RuntimeFunction(placeFile, "inline");
export const machineProjectPlace = new RuntimeFunction(placeFile, "projectPlace");
export const machineLoadPlace = new RuntimeFunction(placeFile, "loadPlace");
export const machineStorePlace = new RuntimeFunction(placeFile, "storePlace");
export const machineReplacePlace = new RuntimeFunction(placeFile, "replacePlace");
export const machineComparePlace = new RuntimeFunction(placeFile, "comparePlace");
export const machineAddI8 = new RuntimeFunction(placeFile, "addI8");
export const machineAddU8 = new RuntimeFunction(placeFile, "addU8");
export const machineAddI16 = new RuntimeFunction(placeFile, "addI16");
export const machineAddU16 = new RuntimeFunction(placeFile, "addU16");
export const machineAddI32 = new RuntimeFunction(placeFile, "addI32");
export const machineAddU32 = new RuntimeFunction(placeFile, "addU32");
export const machineAddI64 = new RuntimeFunction(placeFile, "addI64");
export const machineAddU64 = new RuntimeFunction(placeFile, "addU64");
export const machineLoadWord = new RuntimeFunction(atomicFile, "loadWord");
export const machineStoreWord = new RuntimeFunction(atomicFile, "storeWord");
export const machineExchangeWord = new RuntimeFunction(atomicFile, "exchangeWord");
export const machineCompareWord = new RuntimeFunction(atomicFile, "compareWord");
export const machineAddWord = new RuntimeFunction(atomicFile, "addWord");
export const machineLoadBit = new RuntimeFunction(atomicFile, "loadBit");
export const machineExchangeBit = new RuntimeFunction(atomicFile, "exchangeBit");
export const machineCompareBit = new RuntimeFunction(atomicFile, "compareBit");
export const machineLengthOf = new RuntimeFunction(arrayFile, "lengthOf");
export const machinePushItem = new RuntimeFunction(arrayFile, "pushItem");
export const machineInsertItem = new RuntimeFunction(arrayFile, "insertItem");
export const machinePopItem = new RuntimeFunction(arrayFile, "popItem");
export const machineReserveItems = new RuntimeFunction(arrayFile, "reserveItems");
export const machineClearItems = new RuntimeFunction(arrayFile, "clearItems");
export const machineLiveCount = new RuntimeFunction(bytesFile, "liveCount");
export const machineReserveAdditional = new RuntimeFunction(bytesFile, "reserveAdditional");
export const machineRemoveItem = new RuntimeFunction(sliceFile, "removeItem");
export const machineSubrange = new RuntimeFunction(sliceFile, "subrange");
export const machineCode8 = new RuntimeFunction(faultFile, "code8");
export const machineCode16 = new RuntimeFunction(faultFile, "code16");
export const machineCharacter = new RuntimeFunction(faultFile, "character");
