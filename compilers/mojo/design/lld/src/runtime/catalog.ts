import type { ImplicitlyCopyable } from "@platform/core";

import {
    faultFile,
    slotsFile,
    armFile,
    numberFile,
    numberTextFile,
    textFile,
    blockFile,
    packedFile,
    placeFile,
    listFile,
    sliceFile,
    objectFile,
    frameFile,
    taskFile,
    producerFile,
} from "./files.js";

class RuntimeName implements ImplicitlyCopyable {
    readonly module: string;
    readonly name: string;
    readonly placed: boolean;

    constructor(module: string, name: string, placed: boolean) {
        this.module = module;
        this.name = name;
        this.placed = placed;
    }
}

export type { RuntimeName };

export const runtimeFailure = new RuntimeName(faultFile, "Failure", false);
export const runtimeConversion = new RuntimeName(faultFile, "conversion", false);
export const runtimeMakefailure = new RuntimeName(faultFile, "makefailure", false);
export const runtimeFromnative = new RuntimeName(faultFile, "fromnative", false);
export const runtimeHanded = new RuntimeName(faultFile, "handed", false);
export const runtimeNoclass = new RuntimeName(faultFile, "noclass", false);
export const runtimeReport = new RuntimeName(faultFile, "report", false);
export const runtimeUnreached = new RuntimeName(faultFile, "unreached", false);

export const runtimeUnionwords = new RuntimeName(armFile, "unionwords", false);
export const runtimeUnionParts = new RuntimeName(armFile, "UnionParts", false);
export const runtimeNoarm = new RuntimeName(armFile, "noarm", false);
export const runtimeArmof = new RuntimeName(armFile, "armof", false);
export const runtimeMaybearm = new RuntimeName(armFile, "maybearm", false);
export const runtimePartsof = new RuntimeName(armFile, "partsof", false);
export const runtimeWordsin = new RuntimeName(armFile, "wordsin", false);
export const runtimeOptionalof = new RuntimeName(armFile, "optionalof", false);
export const runtimeDeferarm = new RuntimeName(armFile, "deferarm", false);
export const runtimeUnpackarm = new RuntimeName(armFile, "unpackarm", false);
export const runtimeUnionarm = new RuntimeName(armFile, "unionarm", false);
export const runtimePutarm = new RuntimeName(armFile, "putarm", false);
export const runtimePutbits = new RuntimeName(armFile, "putbits", false);
export const runtimeTakearm = new RuntimeName(armFile, "takearm", false);
export const runtimeDroparm = new RuntimeName(armFile, "droparm", false);
export const runtimeUnionLoan = new RuntimeName(armFile, "UnionLoan", false);
export const runtimeArmloan = new RuntimeName(armFile, "armloan", false);
export const runtimeLoanarm = new RuntimeName(armFile, "loanarm", false);
export const runtimeMaybeloan = new RuntimeName(armFile, "maybeloan", false);
export const runtimeLoanmaybe = new RuntimeName(armFile, "loanmaybe", false);
export const runtimeWideLoan = new RuntimeName(armFile, "WideLoan", false);
export const runtimeWidearm = new RuntimeName(armFile, "widearm", false);
export const runtimeLoanwide = new RuntimeName(armFile, "loanwide", false);
export const runtimeMaybewide = new RuntimeName(armFile, "maybewide", false);
export const runtimeWidemaybe = new RuntimeName(armFile, "widemaybe", false);
export const runtimeNarrowloan = new RuntimeName(armFile, "narrowloan", false);

export const runtimeHalfBits = new RuntimeName(numberFile, "halfBits", false);
export const runtimeBfloatBits = new RuntimeName(numberFile, "bfloatBits", false);
export const runtimeToHalf = new RuntimeName(numberFile, "toHalf", false);
export const runtimeToBfloat = new RuntimeName(numberFile, "toBfloat", false);
export const runtimeRemainder16 = new RuntimeName(numberFile, "remainder16", false);
export const runtimeNan32 = new RuntimeName(numberFile, "nan32", false);
export const runtimeNan64 = new RuntimeName(numberFile, "nan64", false);
export const runtimeInfinity32 = new RuntimeName(numberFile, "infinity32", false);
export const runtimeInfinity64 = new RuntimeName(numberFile, "infinity64", false);
export const runtimeQuotient = new RuntimeName(numberFile, "quotient", false);
export const runtimeRemainder = new RuntimeName(numberFile, "remainder", false);
export const runtimeDivide = new RuntimeName(numberFile, "divide", true);
export const runtimeModulo = new RuntimeName(numberFile, "modulo", true);
export const runtimeRemainder32 = new RuntimeName(numberFile, "remainder32", false);
export const runtimeRemainder64 = new RuntimeName(numberFile, "remainder64", false);
export const runtimeTryleft = new RuntimeName(numberFile, "tryleft", false);
export const runtimeTryright = new RuntimeName(numberFile, "tryright", false);
export const runtimeTrylogical = new RuntimeName(numberFile, "trylogical", false);
export const runtimeTrywhole = new RuntimeName(numberFile, "trywhole", false);
export const runtimePower = new RuntimeName(numberFile, "power", false);
export const runtimeLeft = new RuntimeName(numberFile, "left", true);
export const runtimeRight = new RuntimeName(numberFile, "right", true);
export const runtimeWhole = new RuntimeName(numberFile, "whole", true);

export const runtimeTextof16 = new RuntimeName(numberTextFile, "textof16", false);
export const runtimeTextof32 = new RuntimeName(numberTextFile, "textof32", false);
export const runtimeTextof64 = new RuntimeName(numberTextFile, "textof64", false);

export const runtimeCharacterat = new RuntimeName(textFile, "characterat", false);
export const runtimeCharacterwidth = new RuntimeName(textFile, "characterwidth", false);

export const runtimeAddress = new RuntimeName(blockFile, "Address", false);
export const runtimeAddressof = new RuntimeName(blockFile, "addressof", false);
export const runtimePlaceat = new RuntimeName(blockFile, "placeat", false);
export const runtimeBox = new RuntimeName(blockFile, "Box", false);
export const runtimeLendmaybebox = new RuntimeName(blockFile, "lendmaybebox", false);
export const runtimeReleases = new RuntimeName(blockFile, "Releases", false);
export const runtimeStepbox = new RuntimeName(blockFile, "stepbox", false);
export const runtimeStepblock = new RuntimeName(blockFile, "stepblock", false);
export const runtimeStepobject = new RuntimeName(blockFile, "stepobject", false);
export const runtimeStepmaybe = new RuntimeName(blockFile, "stepmaybe", false);
export const runtimeStepmaybebox = new RuntimeName(blockFile, "stepmaybebox", false);
export const runtimeSteplist = new RuntimeName(blockFile, "steplist", false);
export const runtimeSteparray = new RuntimeName(blockFile, "steparray", false);

export const runtimeWithinmut = new RuntimeName(placeFile, "withinmut", false);
export const runtimeWithintext = new RuntimeName(placeFile, "withintext", false);
export const runtimeWithin = new RuntimeName(placeFile, "within", false);
export const runtimeLend = new RuntimeName(placeFile, "lend", false);
export const runtimeLendmut = new RuntimeName(placeFile, "lendmut", false);
export const runtimeSameobject = new RuntimeName(placeFile, "sameobject", false);
export const runtimeLendmaybe = new RuntimeName(placeFile, "lendmaybe", false);
export const runtimeCopymaybe = new RuntimeName(placeFile, "copymaybe", false);
export const runtimePacked = new RuntimeName(packedFile, "Packed", false);
export const runtimePackedload = new RuntimeName(packedFile, "packedload", false);
export const runtimePackedat = new RuntimeName(packedFile, "packedat", false);
export const runtimePackedfield = new RuntimeName(packedFile, "packedfield", false);
export const runtimePackedelement = new RuntimeName(packedFile, "packedelement", false);
export const runtimePlaceas = new RuntimeName(placeFile, "placeas", false);
export const runtimeTakefrom = new RuntimeName(placeFile, "takefrom", false);
export const runtimeFillplace = new RuntimeName(placeFile, "fillplace", false);
export const runtimeExchangeplace = new RuntimeName(placeFile, "exchangeplace", false);
export const runtimeTakeOption = new RuntimeName(placeFile, "takeoption", false);
export const runtimeEndvalue = new RuntimeName(placeFile, "endvalue", false);
export const runtimeForget = new RuntimeName(placeFile, "forget", false);
export const runtimeValueas = new RuntimeName(placeFile, "valueas", false);
export const runtimeWhich = new RuntimeName(placeFile, "Which", false);
export const runtimeSpace = new RuntimeName(placeFile, "Space", false);
export const runtimePlanned = new RuntimeName(placeFile, "Planned", false);
export const runtimeReleasemaybe = new RuntimeName(placeFile, "releasemaybe", false);
export const runtimeReleaselist = new RuntimeName(placeFile, "releaselist", false);
export const runtimeReleasearray = new RuntimeName(placeFile, "releasearray", false);

export const runtimePoplast = new RuntimeName(listFile, "poplast", false);
export const runtimeRemoveat = new RuntimeName(listFile, "removeat", true);
export const runtimeDrainlist = new RuntimeName(listFile, "drainlist", false);
export const runtimeResizelist = new RuntimeName(listFile, "resizelist", false);
export const runtimeAppendone = new RuntimeName(listFile, "appendone", false);
export const runtimeInsertone = new RuntimeName(listFile, "insertone", false);
export const runtimeBeginsuffix = new RuntimeName(listFile, "beginsuffix", false);
export const runtimeAppendcopied = new RuntimeName(listFile, "appendcopied", false);
export const runtimeAppendlist = new RuntimeName(listFile, "appendlist", false);
export const runtimeAppendarray = new RuntimeName(listFile, "appendarray", false);
export const runtimeTakeelement = new RuntimeName(listFile, "takeelement", false);
export const runtimeEndgap = new RuntimeName(listFile, "endgap", false);
export const runtimeSkippedof = new RuntimeName(listFile, "skippedof", false);
export const runtimeSkippedfrom = new RuntimeName(listFile, "skippedfrom", false);
export const runtimeTailof = new RuntimeName(listFile, "tailof", false);
export const runtimeSpentlist = new RuntimeName(listFile, "spentlist", false);
export const runtimeNumericTable = new RuntimeName(listFile, "numerictable", false);
export const runtimeChanged = new RuntimeName(listFile, "changed", false);

export const runtimeViewlist = new RuntimeName(sliceFile, "viewlist", false);
export const runtimeViewarray = new RuntimeName(sliceFile, "viewarray", false);
export const runtimeReadview = new RuntimeName(sliceFile, "readview", false);
export const runtimeAcknowledgedindex = new RuntimeName(sliceFile, "acknowledgedindex", false);
export const runtimeCheckindex = new RuntimeName(sliceFile, "checkindex", true);
export const runtimePartbounds = new RuntimeName(sliceFile, "partbounds", false);
export const runtimeSafepart = new RuntimeName(sliceFile, "safepart", false);
export const runtimePartof = new RuntimeName(sliceFile, "partof", true);
export const runtimePartfrom = new RuntimeName(sliceFile, "partfrom", true);
export const runtimeSplitcheck = new RuntimeName(sliceFile, "splitcheck", true);
export const runtimeFirstpart = new RuntimeName(sliceFile, "firstpart", false);
export const runtimeSecondpart = new RuntimeName(sliceFile, "secondpart", false);
export const runtimeExchangeat = new RuntimeName(sliceFile, "exchangeat", true);

export const runtimeObjectof = new RuntimeName(objectFile, "objectof", false);
export const runtimeNoobject = new RuntimeName(objectFile, "noobject", false);
export const runtimeNewobject = new RuntimeName(objectFile, "newobject", false);
export const runtimeKnown = new RuntimeName(objectFile, "known", false);
export const runtimeViewobject = new RuntimeName(objectFile, "viewobject", false);
export const runtimeKnownview = new RuntimeName(objectFile, "knownview", false);
export const runtimeTakeobject = new RuntimeName(objectFile, "takeobject", false);

export const runtimeAtomicLoad = new RuntimeName(placeFile, "atomicload", false);
export const runtimeAtomicStore = new RuntimeName(placeFile, "atomicstore", false);
export const runtimeAtomicCompare = new RuntimeName(placeFile, "atomiccompare", false);
export const runtimeAtomicExchange = new RuntimeName(placeFile, "atomicexchange", false);
export const runtimeAtomicAdd = new RuntimeName(placeFile, "atomicadd", false);

export const runtimeKeep = new RuntimeName(frameFile, "Keep", false);
export const runtimeKeepMaybe = new RuntimeName(frameFile, "KeepMaybe", false);
export const runtimeLeaving = new RuntimeName(frameFile, "Leaving", false);
export const runtimeBase = new RuntimeName(frameFile, "Base", false);
export const runtimeStep = new RuntimeName(frameFile, "Step", false);
export const runtimeStepwaits = new RuntimeName(frameFile, "stepwaits", false);
export const runtimeStepitem = new RuntimeName(frameFile, "stepitem", false);
export const runtimeStepends = new RuntimeName(frameFile, "stepends", false);
export const runtimeStepped = new RuntimeName(frameFile, "Stepped", false);
/** [lld] Suspended.close(mut self, loop: Self.StepInput) raises Failure is the default empty terminal suffix. A task overrides it for an ordered root tail. runframe calls close once on terminal return and on escaping failure, before publishing an answer. closeframe calls it for an unfinished cancellation even if child close or reentry fails. Ended frames never run it again. A provisional result whose cleanup fails remains owned until drop, including when taketask reads the failure. */
export const runtimeSuspended = new RuntimeName(frameFile, "Suspended", false);
export const runtimeHeadat = new RuntimeName(frameFile, "headat", false);
export const runtimeHead = new RuntimeName(frameFile, "Head", false);
export const runtimeFrameRef = new RuntimeName(frameFile, "FrameRef", false);
export const runtimeUnopened = new RuntimeName(frameFile, "Unopened", false);
export const runtimeRequestcell = new RuntimeName(frameFile, "requestcell", false);
export const runtimeStoredcell = new RuntimeName(frameFile, "storedcell", false);
export const runtimeTakeinputs = new RuntimeName(frameFile, "takeinputs", false);
export const runtimeFinishround = new RuntimeName(frameFile, "finishround", false);
export const runtimeRequestframe = new RuntimeName(frameFile, "requestframe", false);
export const runtimeFramecell = new RuntimeName(frameFile, "framecell", false);
export const runtimeMakeframe = new RuntimeName(frameFile, "makeframe", false);
export const runtimeBeginsequence = new RuntimeName(frameFile, "beginsequence", false);
export const runtimeRunframe = new RuntimeName(frameFile, "runframe", false);
export const runtimeCloseframe = new RuntimeName(frameFile, "closeframe", false);
export const runtimeWaits = new RuntimeName(frameFile, "waits", false);
export const runtimeAsks = new RuntimeName(frameFile, "asks", false);
export const runtimeRoot = new RuntimeName(frameFile, "Root", false);
export const runtimeRootrights = new RuntimeName(frameFile, "rootrights", false);
export const runtimeRetainroot = new RuntimeName(frameFile, "retainroot", false);
export const runtimeBackgroundroot = new RuntimeName(frameFile, "backgroundroot", false);
export const runtimePollroot = new RuntimeName(frameFile, "pollroot", false);
export const runtimeEndroot = new RuntimeName(frameFile, "endroot", false);
export const runtimeEndframe = new RuntimeName(frameFile, "endframe", false);
export const runtimeReceived = new RuntimeName(frameFile, "received", false);
export const runtimeArrived = new RuntimeName(frameFile, "arrived", false);
export const runtimeTakeitem = new RuntimeName(frameFile, "takeitem", false);
/** [lld] start_task[F: Suspended, //, T: Movable](var frame: F, number: UInt32, loop: F.StepInput) -> Task[T]. Take a fully initialized activation, place it at its stable address through makeframe, install the dispatch number and run the eager first step through runframe. Return sole task ownership even on a captured step failure. Never run before the last guarded input is installed. */
export const runtimeStartTask = new RuntimeName(frameFile, "start_task", false);

/** [lld] Task.attach(deinit self, mut head, state, loop, close, resume_close=False) -> Bool. The pending arm records whether to reenter step for cancellation. A direct close propagates the child failure before the common terminal suffix. received resets the resume state and default reentry before consuming that answer. Use Head.inner for the one outstanding Child. Consume the task through takeover, thereby revoking its former wait. Publish the inner address before calling waits. Return the readiness decision directly. Only an unanswered child suspends the parent. There is no parallel child slot.
 * Base.completed(mut self, var value: T) -> Step fills the sole result slot before returning stepends. Delivery consumes that slot, or close drops it. Head.end_child(mut self) raises and consumes a saved child failure at its selected close point. The chain already consumed the child itself.
 */
export const runtimeTask = new RuntimeName(frameFile, "Task", false);
export const runtimeAsyncSequence = new RuntimeName(frameFile, "AsyncSequence", false);
export const runtimeNextnative = new RuntimeName(producerFile, "nextnative", false);
export const runtimeEndnative = new RuntimeName(producerFile, "endnative", false);
export const runtimeNextitem = new RuntimeName(frameFile, "nextitem", false);
export const runtimeNextitemlooped = new RuntimeName(frameFile, "nextitemlooped", false);
export const runtimeEndsequence = new RuntimeName(frameFile, "endsequence", false);
export const runtimeEndsequencelooped = new RuntimeName(frameFile, "endsequencelooped", false);
export const runtimeDelivery = new RuntimeName(frameFile, "Delivery", false);
export const runtimeSubscription = new RuntimeName(frameFile, "Subscription", false);
export const runtimeOutcome = new RuntimeName(taskFile, "Outcome", false);
export const runtimeTransfer = new RuntimeName(taskFile, "Transfer", false);
export const runtimeReturned = new RuntimeName(taskFile, "Returned", false);
export const runtimeSubscribed = new RuntimeName(frameFile, "subscribed", false);

export const runtimeSlots = new RuntimeName(slotsFile, "Slots", false);
export const runtimeInterior = new RuntimeName(slotsFile, "Interior", false);
export const runtimeSlotcount = new RuntimeName(slotsFile, "slotcount", false);
export const runtimePutslot = new RuntimeName(slotsFile, "putslot", false);
export const runtimeReadslot = new RuntimeName(slotsFile, "readslot", false);
export const runtimeEditslot = new RuntimeName(slotsFile, "editslot", false);
export const runtimeTakeslot = new RuntimeName(slotsFile, "takeslot", false);
export const runtimeTransferslots = new RuntimeName(slotsFile, "transferslots", false);
export const runtimeSlideslots = new RuntimeName(slotsFile, "slideslots", false);
export const runtimeExclusivecell = new RuntimeName(slotsFile, "exclusivecell", false);
export const runtimeConstantplace = new RuntimeName(placeFile, "constantplace", false);
export const runtimeAccesscell = new RuntimeName(slotsFile, "accesscell", false);
export const runtimeInspectcell = new RuntimeName(slotsFile, "inspectcell", false);

export const runtimeReserveadditional = new RuntimeName(listFile, "reserveadditional", false);
export const runtimeDetachafter = new RuntimeName(listFile, "detachafter", false);
export const runtimeDuplicate = new RuntimeName(listFile, "duplicate", false);

export const runtimeCheckedscalar = new RuntimeName(faultFile, "checkedscalar", true);
export const runtimeEnddetached = new RuntimeName(listFile, "enddetached", false);

/** [lld] ready_task[T](value, number) stores an owned result in Base[T], marks it ended and answered and transfers the block into Task[T]. No step or user input is retained. */
export const runtimeReadyTask = new RuntimeName(frameFile, "ready_task", false);
/** [lld] failed_task[T](failure, number) publishes the same answer with an empty value and the escaping failure. */
export const runtimeFailedTask = new RuntimeName(frameFile, "failed_task", false);
/** [lld] Destroy an already consumed or abandoned eager answer with its exact Base[T] type. */
export const runtimeFreeframe = new RuntimeName(frameFile, "freeframe", false);
