// Part 24 section 1. This is the shared import boundary for the four writers.
// Names here permit reading. Only the smaller set below permits construction.
import assert from "node:assert/strict";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const shared = fileURLToPath(new URL("../../src", import.meta.url));
const command = resolve(shared, "../../../cli/command/src");
const words = text => new Set(text.split(/\s+/).filter(Boolean));
const modules = new Map();
function allow(path, names) {
    const symbols = modules.get(path) ?? new Set();
    for (const name of words(names)) {
        symbols.add(name);
    }
    modules.set(path, symbols);
}

allow("base/identity/arena", `Arena`);
allow("base/identity/id", `Id`);
allow("base/identity/list", `IdList`);
allow("base/identity/pair-index", `PairIndex`);
allow("base/identity/table", `Table`);
allow("base/identity/sets", `IdSet SetId noMembers IdSets`);
allow("base/identity/uint32-vector", `Uint32Vector zeros`);
allow("base/order/circles", `Circles`);
allow("base/order/graph", `Graph`);
allow("base/order/order", `nextMergeWidth OrderedPositions`);
allow("base/order/range", `fits`);
allow("base/order/stack", `editLast`);
allow("base/text/digits", `digit base appendNumber numberEnd`);
allow("base/text/scalar-rows", `numberAt rowOf has`);
allow("base/text/text-index", `TextIndex`);
allow("platform/bits", `NumericBits`);
allow("platform/text", `unitWidth width16 usesUtf16 length16 width8 hasScalar SourceText`);
allow("syntax/tokens/characters", `decimal identifierStart identifierPart`);
allow(
    "names/declarations/standard",
    `NumericDomain domainInt8 domainInt16 domainInt32 domainInt64 domainInt128 domainUInt8 domainUInt16 domainUInt32 domainUInt64 domainUInt128
    domainFloat16 domainBFloat16 domainFloat32 domainFloat64 numericTypes domainAt Library libraryArray libraryList
    librarySlice libraryTask
    librarySequence libraryAsyncSequence libraryError
    standardTypes libraryAt PlainCapability plainStorage ThreadCapability sendable
    shareable TransferCapability copyable implicitlyCopyable`,
);
allow(
    "types/domains/domains",
    `Kind kindChar kindInt8 kindInt16 kindInt32 kindInt64 kindInt128 kindUInt8 kindUInt16 kindUInt32 kindUInt64 kindUInt128 kindFloat16 kindBFloat16
    kindFloat32 kindFloat64 kindArray kindList kindSlice
    kindTask kindSequence kindAsyncSequence kindError
    kindBoolean kindString kindNever kindAbsence kindVoid kindStaticValue kindCallable
    kindUnion kindRecord kindNominal kindInterface numeric labelOf lengthVaries hasElements grows steps
    produces insideAt scalarDomain libraryKind atomicDomain convertPreserve convertIntegerModulo convertRoundInteger
    convertTruncateOrFault convertRoundFloat floating conversionRule ConversionRule`,
);
allow("types/domains/integers", "whole");
allow(
    "types/domains/numbers",
    `widthOf signedInteger fractionOf biasOf widen16 narrow16 floatBits encodeLiteral numberIn`,
);
allow(
    "types/domains/operators",
    `faultZeroDivisor faultShiftRange faultConversionRange faultBounds faultOrder
    faultThrow modeExact modeWrapping modeIEEE policy
    NumericOperation platformPower NumericConversion convertingTo relationEqual relationNotEqual relationLess
    relationLessEqual relationGreater relationGreaterEqual compareTruth compareText compareIdentity compareExternal
    CompareSubject orderOf Fault ArithmeticPolicy PlainSubject Relation`,
);
allow("types/domains/value", `Scalar zeroBits truth`);
allow("types/builtins/orders", "OrderArgument MemoryOrder relaxed acquire release acquireRelease sequential");
allow(
    "types/builtins/operations",
    `Family Inputs familyList familyText familyPlace builtErrorText
    builtLoad builtStore builtAtomicExchange builtFetchAdd builtCompareExchange builtCount builtAdd builtInsert
    builtPop builtRemove builtExchange builtClear builtReserve builtResize builtPart
    builtPartToChange builtHalves builtHalvesToChange
    builtCharacter builtCharCode builtCode8 builtCode16

    builtReplaceValue ElementUse
    BuiltIn`,
);
allow("core/storage/block", `Block`);
allow(
    "core/storage/constant",
    `StaticConstant ScalarConstant TextConstant AbsentConstant AggregateConstant ChangedElement FilledConstant
    CallableConstant Constant ConstantId`,
);
allow("core/storage/delivery", `Delivery`);
allow(
    "core/storage/key",
    `InstanceKey ClosureKey DeliveryKey ExternalKey ModuleConstantKey InstanceId ClosureId BodyId DeliveryId
    ExternalId ModuleConstantId`,
);
allow("core/storage/packed", `PackedPlacement PackedField PackedProjection arrayBytes`);
allow(
    "core/storage/layout",
    `hidden resource laidOut FieldDeclaration Field ClassForm ClassLayout RecordLayout InterfaceLayout Requirement
    FieldPart ArmPart ElementsPart PayloadPart CleanupPart partType EndKind NoEnd Storage Cleanup`,
);
allow("core/storage/marks", `ScopeMark LoopMark ScopeId LoopId rootScope`);
allow(
    "core/storage/origin",
    `roleAcknowledged roleWritten roleTransfer roleImplicitCopy roleTemporary roleArgument roleReceiver roleResult
    roleClosing roleCondition roleOmitted roleSuspension Origin OriginRole`,
);
allow(
    "core/storage/place",
    `FieldStep ElementStep ArmStep TargetStep MemberField SharedStep Step stepType selector
    PlaceRoot Place PlaceId Operand Taken`,
);
allow("core/storage/run", `Run BodyPool ProgramPool VerifiedPool ReadPool`);
allow("core/storage/signature", `Definition Input CallSignature`);
allow(
    "core/storage/slot",
    `InputSlot CaptureSlot SlotUse localSlot constantSlot temporarySlot resultSlot loopSlot SlotRole SlotName Slot
    SlotId isLoop isLocal isResult isTemporary`,
);
allow(
    "core/operations/build",
    `Begin Complete ArrayBuild ArrayFill Capture ClosureBuild InterfaceBuild Widen Join Quoted Build`,
);
allow(
    "core/operations/control",
    `Scope Choose Loop Handler Finalizer Protect ReturnExit BreakExit ContinueExit ThrowExit Exit Leave Start
    Background Await Yield Advance Control`,
);
allow("core/operations/operation", `Operation OperationRow OperationId`);
allow("core/operations/parts", `Unpack NamedElement OtherElements UnpackList Parts partsOf`);
allow("core/operations/split", `Split`);
allow("core/operations/transfer", `Move Copy Borrow Write Pin Unpin Transfer`);
allow("core/operations/compute", `Arithmetic Unary Compare Not Convert Bound Test Compute`);
allow(
    "core/operations/machine",
    `MachineTarget MachineOp ReplaceValue cloneOf validMachineShape validWord
    Storage StorageMethod storageAllocate storageCapacity storagePut storageRead storageEdit storageTake storageEnd storageTransfer storageSlide storageFree
    Interior InteriorMethod interiorEnclose interiorOpen interiorExclusive interiorAccess interiorInspect
    Atomic AtomicKind successOrder Init Load Store Exchange CompareExchange FetchAdd
    ListAction ListActionKind ListMethod listLen listPush listInsert listAppend listAppendOwned listPop listRemove listSwap listClear listReserve Resize
    SliceAction SliceMethod slicePart slicePartToChange
    ScalarUnit ScalarMethod scalarCharCode scalarCode8 scalarCode16 scalarFromCode
    ErrorAction ErrorMethod errorError errorNativeError errorMessage`,
);
allow("types/rows/carrier", "Carrier CarrierForm carrierBlock carrierUnsafeCell carrierWord");
allow("program/rows/driver", "Driver");
allow("source/conditions", "ConditionEvidence Unknown None Required Stated AboveMinimum Residual Condition");
allow("core/operations/call", `SlotTarget ValueTarget Target bodyOfTarget externalOfTarget Call elementUse`);
allow(
    "core/bodies/function",
    `ordinaryForm taskForm sequenceForm asyncSequenceForm Application Instance Closure BodyForm`,
);
allow("program/rows/boundary", `Overload External ModuleConstant ExportedAlias Entry Module Site`);
allow("program/rows/packed", `AddressDemand`);
allow(
    "program/rows/attributes",
    `AttributeMember AttributeSubject AttributeArgument Attribute Inputs Attributes attrInline attrAlign attrPacked attrCname
    attrDeprecated CoreMarker attrFunction attrClass attrRecord attrMethod attrField attrConstructor attrParameter
    AttributePlace`,
);
allow("program/rows/kernels", `FixedFunction KernelBinding KernelInstance KernelCapture KernelLaunch Kernels`);
allow("platform/choice", `Choice isLeft leftValue rightValue`);
allow(
    "platform/core",
    `isUint32 invalidRange uint32 int32 float64 borrow mut owned origins ImplicitlyCopyable move is Error`,
);
allow("platform/ieee", `FloatCodec createFloatCodec packFloat unpackFloat`);
allow("platform/input", `ByteWidth InputBytes holdBytes requestWidth narrowWidth byteWidth`);
allow("platform/list", `List createList rowCount rowAt editRow appendRow replaceRow exchangeRow swapRows popRow`);
allow("platform/names", `Names createNames nameCount findName nameAt internName`);
allow("platform/strings", `validLabel unitLength scalarAt sliceUnits startsAt findUnits lastUnits`);
allow("platform/unicode", `TextPieces createText appendText appendScalar finishText removePart`);
allow("platform/utf8", `decodeSource`);
allow(
    "platform/wide",
    `Wide wideWord wideInteger truncateWide appendDigit addWide subtractWide multiplyWide quotientWide remainderWide
    andWide orWide xorWide invertWide negateWide shiftLeftWide shiftRightWide signedWide unsignedWide compareWide
    wideLength lowWord wideBits`,
);
allow("platform/words", `hashPair`);

allow(
    "types/rows/type-rows",
    "Type TypeId TypeRow TypeRange Primitive ClassType InterfaceType Signature RecordType UnionType LibraryType StaticValue PassingMode readPassing mutablePassing ownedPassing sameTypeId",
);
allow("types/builtins/open-numbers", "OpenNumber");
allow("names/declarations/core", "CoreMarker");
allow(
    "types/rows/origins",
    "Origin ResultBinding ResultBindingId ResultMode Provider ResultOrigin OriginExtent valueMode readMode mutableMode",
);
allow("types/rows/type-names", "TypeKind typeName");
allow("types/formation/formation", "Types");
allow("types/formation/bounds", "ThreadPromise");
allow(
    "syntax/tokens/operators",
    `NumericOperator opAdd opSubtract opMultiply opDivide opRemainder opPower opBitAnd opBitOr opBitXor
    opShiftLeft opShiftRight opShiftRightUnsigned opLess opLessEqual opGreater opGreaterEqual opPositive opNegate opComplement shift`,
);
allow("command/output/json", "listed quoted texts");
allow("command/output/line", "commandLine pathArgument");
allow("command/output/output", "Output");
allow("command/package/metadata", "ObjectValue Value jsonOf");
allow("command/package/npm", "installed");
allow("command/package/sources", "isFile shown");
allow("command/project/answer", "Answer OmittedInput OmittedType");
allow("command/project/plan", "Entry Plan");
allow("command/project/question", "Question Use SourceType Library");
allow("command/run", "run");
allow("command/settings/exports", "readExports");
allow("command/settings/fields", "Fields");
allow("command/settings/paths", "holds within between cleaned forward");
allow("command/target", "Installed Target");
allow("program/types/type-text", "textOfType textOfInstance");
allow("source/project", "ModuleId ModuleKey");
allow("source/position", "Position");
allow("source/span", "Span");
allow(
    "source/external",
    "BoundedInput boundFresh boundReceiver ExternalUse ParameterRule Effects Passing CallRule DeviceClass DeviceOperation ForeignLink OperationSupport OperationRule PlaceRule InputRules RulesId ExternalRules",
);
allow(
    "source/facts",
    `NativeSlots RuntimeRole roleGpuAt rolePointer roleSimdPacked roleGpuLaunch roleTargetLinux roleTaskBackground roleTaskSuspend roleFailureHost roleFailureClaim roleMemoryList roleMemoryArray rolePointerAddress rolePointerCopyPrefix rolePointerCast rolePointerRead rolePointerWrite rolePointerOffset roleSimdPack roleSimdLanes roleSimdLoad roleSimdStore roleSimdGather
    Write writesNothing writesContents writesWhole Subject subjectWhole subjectReceiver subjectInput subjectType
    subjectResult Fails Ends Reenters Keeps Escapes Accepts Writes CallTime calledNever calledDuring calledLater calledRepeated
    calledForeign calledOverlapping CallbackExecutor Requires AnyThread ProgramThread InputThread ThreadFact Category
    categoryValue categoryOwner categoryHandle Identity Equality Crossing Released Takes ClassFact AllowedText AllowedNumber AllowedTruth
    AllowedValue DeviceFact AttributePlace attrFunction attrClass attrRecord attrMethod attrField attrConstructor attrParameter MarkerFact Fact`,
);
allow("core/operations/control", "Item Element Scalar Produce");
allow("core/operations/compute", "Comparison below through");
allow("core/bodies/function", "Constructor constructorForm");
allow("core/bodies/body", "Body Result");
allow("core/bodies/edge", "Edge EdgeWay wayCompleted wayFailed wayClosed wayLeft wayYes wayNo wayEnded");
allow("core/bodies/fillers", "Fillers wholeSlot behind filled");
allow("core/bodies/inputs", "resultOf returnedTo partSlots");
allow("core/bodies/walk", "blocksOf Cursor last suspends");
allow(
    "core/bodies/verified",
    `Verified FunctionEnd Effect Use UseAction Subject Recipient Callee Thread None Conversion
    Prefix PrefixSource Direct Arm neverFails releaseFailureOnly writtenFailurePossible useRead useChange useTake usePut
    useLend useEnd`,
);
allow(
    "core/bodies/release",
    `Release Flag FlagId FlagChange always Always ByFlag IfReady ifReady ScopeExit Action
    ActionId RunEnd Select Install EndRemaining Lose Work RemainingParts RemainingPartsId LiveParts EndOrder Whole Range
    LivePlace Replacement ReplacementId FirstStore Occupied Conditional reverseDeclaration descendingIndex Site StartId
    Start EnterBody Empty Replace Shorten Suspend FailedEnd Context Closing ClosingId Waiting WaitingId Destination
    Route RouteId Possible Impossible Answer First Next Completed LoopBody LoopStep AfterLoop Handler Finalizer Paused
    ResumeWaiting Caller CallerError Closer Stop Frame FrameId FrameDelivery FrameSignal Support SupportId frameValue
    frameError frameRequest frameExhausted`,
);
allow(
    "core/bodies/ways",
    `BlockId Proof ProofId Reason Result Normal Returning Raising Breaking Continuing ClosingBody
    Void Value Unreachable ExcludedArm ResolvedEffect ProvedCheck NoSuchOutcome`,
);
allow("program/rows/program", "Program");
allow("program/rows/body-list", "BodyList SlotSpace");
allow("program/rows/function-source", "argument buildAt functionSource FunctionSource");
allow("program/targets/suppliers", "Supplier Suppliers InputSupplier");
allow("program/rows/kernel-checks", "KernelPlan FeatureUse FeatureGuard KernelAccess FeatureTest CaptureField");
allow("program/rows/order", "written allOperations");
allow("program/rows/outline", "Outline Spot");
allow("program/rows/operands", "Operands");
allow("program/reads/slot-access", "SlotAccess SlotNumbers lentSlots base whole");
allow("program/reads/read-rule", "Placement Original Moment");
allow("program/reads/construction", "construction Construction Store");
allow("program/reads/chain", "chain Chain Branch");
allow("program/reads/guard", "guard LoopGuard");
allow("program/reads/pattern", "pattern Pattern Interval");
allow("program/reads/nesting", "late ordered Site At Original Nesting Reads nesting");
allow(
    "program/types/type-contents",
    `TypeContents TypeEdge PartPath activeType optionalPayload bindingType releasedElement copiedHandle
    FieldPart ArmPart ArgumentPart DeliveryPart InputPart ResultPart ImplementationPart CapturePart`,
);
allow("program/loans/flow", "LoanFlow");
allow("program/loans/nodes", "inputCount");
allow("program/loans/sources", "LoanSources");
allow("program/loans/table", "LentPlace LoanEdge");
allow("program/targets/selection/failures", "Failures");
allow(
    "program/targets/selection/selection",
    "select Selection SelectionIssue Choice ById ByName Demand Entry SelectedKernels",
);
allow("program/targets/selection/storage", "storage StorageUses StorageNeeds");
allow("program/rows/demand", "DemandIndex");
allow("program/targets/callers", "startsTask uses Reached Callers");
allow("program/types/outside", "Outside");
allow("program/targets/control/frames", "Frames");
allow("program/targets/selection/ready", "ready ReadyTasks Immediate makerOf frameBody");
allow("program/targets/control/stays", "Stays");
allow("program/targets/control/storage", "wholeBacking stableArm jointActivation");
allow("program/targets/control/regions", "Region");
allow("program/targets/control/cases", "Case");
allow("program/targets/control/releases", "Projection project Retained wholeEnd");
allow("program/types/public-names", "TypeNames");
allow("program/targets/supply", "Supply");
allow("program/targets/refusal", "unsupported siteOf Refusal SourceSite");
allow("program/targets/releasing", "Releasing");

// The command has its own roots. The platform declarations come from the host.
export function targetSources() {
    return [...modules.keys()].map(path => path + ".ts").filter(path => existsSync(resolve(shared, path)));
}

const constructible = words(
    "Suppliers PackedProjection ById ByName BodyList Supply Refusal SourceSite NativeSlots SlotAccess Releasing LoanSources Callers Stays Frames Operands Fillers Outline Cursor SlotNumbers",
);
// Part 24 also grants read-only field types. Use the declaring path here.
// This gives no additional imports from the modules behind a selection.
const fieldTypes = new Map([
    ["source/facts.BoundedInput", words("same")],
    ["source/facts.HiddenStorage", words("present stored pending")],
    ["program/targets/selection/invocations.Reached", words("any body release value requirement")],
    ["program/targets/selection/suppliers.Suppliers", words("carriesJob resolve input")],
    ["program/targets/selection/suppliers.InputSupplier", words("supplier invocation callExecutor endExecutor")],
    ["program/targets/selection/jobs.Supplier", words("source value operation body position")],
    ["program/rows/program.Refusal", words("code message site related")],
    ["program/rows/program.SourceSite", words("source instance start")],
    ["program/rows/demand.UseSite", words("origin home source body operation")],
    ["program/targets/selection/demand.SelectedKernels", words("hosts launches devices")],
    [
        "program/loans/nodes.LoanNodes",
        words("slots outside count slot constant field functionInput functionResult member view released"),
    ],
]);

const fields = new Map([
    ["NativeSlots", words("explicitReceiver")],
    ["Driver", words("start install frame report executor host claim")],
    ["Failures", words("body value requirement operation")],
    ["Chain", words("count at otherwise")],
    ["Nesting", words("at via spares")],
    ["Stays", words("body inside holders outline")],
    [
        "TypeContents",
        words(
            `first next edge reads changes containsLoan functions interfaces finish visible hookThrows throws group owned named exposure`,
        ),
    ],
    ["CallbackExecutor", words("fresh")],
    ["SourceType", words("instance module exported")],
    ["DemandIndex", words("body entry external constant delivery release target call retainsTask")],
    ["ThreadPromise", words("count parameter capability")],
    [
        "Program",
        words(`main driverRoots packed addressCount address at entry alias attributes kernels aliases site position name types modules module instances instance closure closures entries
        constant constants component value values delivery deliveries externals external input field fieldsOf classForm classLayout recordLayout
        interfaceLayout requirement requirementAt part cleanup copies implicit threadPromise sendable shareable callableOnce threadQualified threadBound`),
    ],
    [
        "Verified",
        words(`body at block start route action release remaining replacement flag change exit proof closing waiting support
        livePlace frameRow delivery use prefixRow source starts boundaries answer arrival exits continuations replaced end flags fails effect reached completes nextReached
        live frame uses conversion request prefix blockCount startCount routeCount actionCount releaseCount remainingCount
        replacementCount flagCount changeCount exitCount proofCount closingCount waitingCount supportCount livePlaceCount
        frameRowCount deliveryCount useCount prefixRowCount sourceCount`),
    ],
    [
        "Body",
        words(`inputs captures result root rootScope error row operation at slot place step taken member capture element
        slotCount operationCount scopeCount loopCount placeCount`),
    ],
    ["Outline", words("count size spot operation inside owner scope last scopeOf inBlock contains within")],
    ["Supply", words("at repeated")],
    ["PackedPlacement", words("type cap count at field alignment size stride")],
    [
        "Types",
        words(`binding nativeKey staticValue at count open carrier applied argument arguments typeKind kind element extent parameterCount parameterAccess parameterType resultType
        resultBinding resultBindingId name fixed length alternative alternativeCount argumentCount hiddenArgument fieldName fieldPosition member memberCount size`),
    ],
]);

function canonical(file) {
    return existsSync(file) ? realpathSync(file) : resolve(file);
}
function sharedPath(file) {
    const rel = relative(shared, file);
    if (rel === ".." || rel.startsWith(".." + sep)) {
        return undefined;
    }
    return rel.replaceAll(sep, "/").replace(/\.[cm]?[tj]s$/, "");
}

// Tsonic narrows nominal variants. Without a distinct class identity TypeScript
// may eliminate two variants together when the first is a structural subset.
function nominalSource(file, version) {
    if (!file || !sharedPath(file.fileName)) {
        return file;
    }
    let start = 0,
        text = "";
    for (const row of file.statements) {
        if (!ts.isClassDeclaration(row)) {
            continue;
        }
        text += file.text.slice(start, row.members.pos) + "private readonly __identity: never;";
        start = row.members.pos;
    }
    return start ? ts.createSourceFile(file.fileName, text + file.text.slice(start), version, true) : file;
}

// Resolve .js imports to their .ts sources, exactly as for the writer build.
// Source texts supplied in memory take precedence over disk files.
function load(files, root) {
    const sources = new Map();
    for (const [name, text] of files instanceof Map ? files : files.map(name => [name, undefined])) {
        const file = canonical(resolve(root, name));
        sources.set(file, text ?? readFileSync(file, "utf8"));
    }
    // The compiler supplies these intrinsics without a source module. Preserve
    // the receiver through Tsonic modes and narrow it on either arm of is<T>.
    const core = `
        export declare function is<T>(value: unknown): value is T;
        export declare function move<T>(value: T): T;
        export type borrow<T, O = unknown> = T;
        export type mut<T, O = unknown> = T;
        export type owned<T> = T;
        export type origins<T, O = unknown> = T;
        export type uint32 = number;
        export type int32 = number;
        export type float64 = number;
    `;
    sources.set(
        resolve(shared, "platform/core.ts"),
        core + "\ndeclare global {" + core.replaceAll("export declare ", "").replaceAll("export ", "") + "}",
    );
    const options = {
        target: ts.ScriptTarget.ESNext,
        module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        noLib: true,
        types: [],
        allowJs: true,
        strictNullChecks: true,
        noEmit: true,
        paths: { "@command/*": [command + "/*"], "@*": [shared + "/*"] },
    };
    const host = ts.createCompilerHost(options);
    const directories = new Set();
    for (const file of sources.keys()) {
        for (let d = dirname(file); !directories.has(d); d = dirname(d)) {
            directories.add(d);
        }
    }
    const disk = host.getSourceFile.bind(host);
    host.getSourceFile = (name, version, ...args) =>
        sources.has(name)
            ? ts.createSourceFile(name, sources.get(name), version, true)
            : nominalSource(disk(name, version, ...args), version);
    host.fileExists = path => sources.has(path) || ts.sys.fileExists(path);
    host.directoryExists = path => directories.has(path) || ts.sys.directoryExists(path);
    const program = ts.createProgram([...sources.keys()], options, host);
    return { program, sources };
}

function commandPath(file) {
    const rel = relative(command, file);
    if (rel === ".." || rel.startsWith(".." + sep)) {
        return undefined;
    }
    return "command/" + rel.replaceAll(sep, "/").replace(/\.[cm]?[tj]s$/, "");
}

function moduleName(checker, specifier) {
    // The installed build entry resolves outside src. Keep its boundary when
    // the checkout dependency is installed as well as when it is absent.
    if (specifier.text === "@tsonic/host/build") {
        return "tsonic/host/build";
    }
    const declaration = checker.getSymbolAtLocation(specifier)?.valueDeclaration;
    if (declaration) {
        const file = canonical(declaration.getSourceFile().fileName);
        return sharedPath(file) ?? commandPath(file);
    }
    const path = specifier.text;
    if (path.startsWith("@")) {
        return path.slice(1).replace(/\.[jt]s$/, "");
    }
    if (!path.startsWith(".") && !path.startsWith("/")) {
        return undefined;
    }
    return sharedPath(canonical(resolve(dirname(specifier.getSourceFile().fileName), path)));
}

function namesOf(node) {
    if (ts.isImportTypeNode(node)) {
        return node.qualifier ? [node.qualifier.getText().split(".")[0]] : [];
    }
    if (ts.isImportEqualsDeclaration(node)) {
        return [];
    }
    const clause = ts.isImportDeclaration(node) ? node.importClause?.namedBindings : node.exportClause;
    if (!clause || !("elements" in clause)) {
        return [];
    }
    const names = clause.elements.map(element => (element.propertyName ?? element.name).text);
    if (node.importClause?.name) {
        names.push("default");
    }
    return names;
}

function specifierOf(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        return node.moduleSpecifier;
    }
    if (ts.isImportTypeNode(node)) {
        return node.argument.literal;
    }
    if (ts.isImportEqualsDeclaration(node)) {
        return node.moduleReference.expression;
    }
    if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
            (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
        return node.arguments[0];
    }
}

// Command inputs are used to read native declarations and to name output files.
// They do not grant a writer any additional access to the checked program.
const commandInputs = new Map([
    ["index", words("NativeSlots")],
    ["command/project/answer", words("Constant")],
    ["command/package/metadata", words("ListValue TextValue WordValue")],
    ["command/package/sources", words("realFolder")],
]);

// TypeScript cannot bind the files that part 14 reads through native compilers.
function nativeSource(node, specifier, root) {
    if (!ts.isImportDeclaration(node) && !ts.isExportDeclaration(node)) {
        return false;
    }
    const name = specifier.text;
    if (!name.startsWith("./") && !name.startsWith("../")) {
        return false;
    }
    const suffix = extname(name);
    if (![".cs", ".rs", ".mojo"].includes(suffix)) {
        return false;
    }
    const path = resolve(dirname(specifier.getSourceFile().fileName), name);
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
        return false;
    }
    const file = realpathSync(path);
    const rel = relative(root, file);
    return extname(file) === suffix && !isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + sep);
}

// Only static imports in Node build scripts can read the build interface.
// No such names are part of a target's program or command inputs.
const buildHelpers = words(
    "build compilerEntries formats frontendEntries importPlatform loadCompiler portable state targetInputs targetSources verify",
);

function checkImport(node, checker, fail, file, root) {
    const specifier = specifierOf(node);
    if (!specifier) {
        return;
    }
    if (!ts.isStringLiteralLike(specifier)) {
        return fail(node, "nonliteral dependency");
    }
    const path = moduleName(checker, specifier);
    if (path === undefined) {
        if (
            specifier.text.startsWith(".") &&
            !checker.getSymbolAtLocation(specifier) &&
            !nativeSource(node, specifier, root)
        ) {
            fail(node, "unresolved dependency " + specifier.text);
        }
        return;
    }
    const names = namesOf(node);
    if (names.length === 0) {
        return fail(node, "named imports required for @" + path);
    }
    for (const name of names) {
        if (modules.get(path)?.has(name)) {
            continue;
        }
        if (
            ts.isImportDeclaration(node) &&
            file.startsWith("build/") &&
            file.endsWith(".mjs") &&
            specifier.text === "@tsonic/host/build" &&
            buildHelpers.has(name)
        ) {
            continue;
        }
        if (ts.isImportDeclaration(node) && file.startsWith("command/")) {
            if (commandInputs.get(path)?.has(name)) {
                continue;
            }
            if (file === "command/reader.mojo.ts" && path === "mojo/bytes" && name === "input") {
                continue;
            }
        }
        fail(node, "unlisted @" + path + "." + name);
    }
}

// Resolve the receiver type, rather than assuming that any property named
// "rows" belongs to the compiler. Local writer records have no restrictions.
function owners(checker, expr) {
    const type = checker.getNonNullableType(checker.getTypeAtLocation(expr));
    const result = [];
    for (const part of type.isUnionOrIntersection() ? type.types : [type]) {
        const symbol = part.getSymbol();
        const file = symbol?.declarations?.[0]?.getSourceFile().fileName;
        // A command supplies its question to the writer. Only the answer belongs to the writer.
        const input = file && commandPath(file);
        const path = file && (sharedPath(file) ?? (input === "command/project/question" ? input : undefined));
        if (path) {
            result.push({ path, name: symbol.name, type: part });
        }
    }
    return result;
}

function assignment(node) {
    const parent = node.parent;
    if (ts.isParenthesizedExpression(parent)) {
        return assignment(parent);
    }
    if (ts.isDeleteExpression(parent)) {
        return true;
    }
    if (ts.isPostfixUnaryExpression(parent) || ts.isPrefixUnaryExpression(parent)) {
        return parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken;
    }
    return (
        ts.isBinaryExpression(parent) &&
        parent.left === node &&
        parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    );
}

// A constructed output belongs to the target. A binding that can be
// redirected to an input cannot be used as evidence of fresh storage.
function freshLocal(checker, expr, name) {
    if (!constructible.has(name) || !ts.isIdentifier(expr)) {
        return false;
    }
    const symbol = checker.getSymbolAtLocation(expr);
    const row = symbol?.valueDeclaration;
    if (!row || !ts.isVariableDeclaration(row) || !row.initializer || !ts.isNewExpression(row.initializer)) {
        return false;
    }
    if (!owners(checker, row.initializer).some(owner => owner.name === name)) {
        return false;
    }
    function rebound(part) {
        if (ts.isIdentifier(part) && assignment(part) && checker.getSymbolAtLocation(part) === symbol) {
            return true;
        }
        return ts.forEachChild(part, rebound);
    }
    return !rebound(row.parent.parent.parent);
}

function constructedHere(checker, expr, name, declaration) {
    return (
        declaration &&
        ts.isPropertyDeclaration(declaration) &&
        !(ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Readonly) &&
        freshLocal(checker, expr, name)
    );
}

// Part 9 passes Body.rows directly to the two published operand readers.
// Resolve the actual declaration so a writer cannot substitute a same-named function.
function operandRows(checker, node) {
    const call = node.parent;
    if (!ts.isCallExpression(call) || call.arguments[0] !== node) {
        return false;
    }
    const reader = checker.getResolvedSignature(call)?.declaration;
    if (!reader || sharedPath(reader.getSourceFile().fileName) !== "program/rows/function-source") {
        return false;
    }
    return reader.name?.text === "argument" || reader.name?.text === "buildAt";
}

function checkMember(checker, node, expr, key, fail) {
    for (const { path, name, type } of owners(checker, expr)) {
        const label = name + "." + key;
        const declared = type.getProperty(key)?.declarations?.[0];
        if (assignment(node) && !constructedHere(checker, expr, name, declared)) {
            fail(node, "write to " + label);
        }
        if (path.startsWith("base/") || path.startsWith("platform/")) {
            continue;
        }
        const permitted = fields.get(name);
        if (name === "Body" && key === "rows" && operandRows(checker, node)) {
            continue;
        }
        const readable = modules.get(path)?.has(name)
            ? !permitted || permitted.has(key)
            : fieldTypes.get(path + "." + name)?.has(key);
        if (!key || !readable) {
            fail(node, "unlisted member " + label);
        } else if (
            declared &&
            ts.getCombinedModifierFlags(declared) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)
        ) {
            fail(node, "private member " + label);
        } else if (!permitted && !declared) {
            fail(node, "unknown member " + label);
        } else if (
            declared &&
            ts.isMethodDeclaration(declared) &&
            declared.parameters.some(p => p.name.getText() === "this" && p.type?.getText().startsWith("mut<"))
        ) {
            fail(node, "write through " + label);
        }
    }
}

function required(checker, expr, seen = new Set()) {
    if (seen.has(expr)) {
        return false;
    }
    seen.add(expr);
    if (ts.isParenthesizedExpression(expr) || ts.isNonNullExpression(expr) || ts.isAsExpression(expr)) {
        return required(checker, expr.expression, seen);
    }
    if (ts.isIdentifier(expr)) {
        const declaration = checker.getSymbolAtLocation(expr)?.valueDeclaration;
        return (
            declaration &&
            ts.isVariableDeclaration(declaration) &&
            declaration.initializer &&
            required(checker, declaration.initializer, seen)
        );
    }
    if (ts.isCallExpression(expr)) {
        return required(checker, expr.expression, seen);
    }
    if (!ts.isPropertyAccessExpression(expr) && !ts.isElementAccessExpression(expr)) {
        return false;
    }
    return (
        owners(checker, expr.expression).some(owner => /^(core|program)\//.test(owner.path)) ||
        required(checker, expr.expression, seen)
    );
}

function use(checker, node, fail, file, root) {
    checkImport(node, checker, fail, file, root);
    if (ts.isNewExpression(node) || ts.isExpressionWithTypeArguments(node)) {
        for (const { path, name } of owners(checker, node.expression)) {
            if (
                !path.startsWith("base/") &&
                !path.startsWith("platform/") &&
                !constructible.has(name) &&
                !(path === "program/reads/nesting" && name === "Site")
            ) {
                fail(node, "cannot construct " + name);
            }
        }
    } else if (ts.isPropertyAccessExpression(node)) {
        checkMember(checker, node, node.expression, node.name.text, fail);
    } else if (ts.isElementAccessExpression(node)) {
        const key = ts.isStringLiteralLike(node.argumentExpression) ? node.argumentExpression.text : "";
        checkMember(checker, node, node.expression, key, fail);
    } else if (ts.isObjectBindingPattern(node)) {
        for (const field of node.elements) {
            const key = (field.propertyName ?? field.name).text;
            checkMember(checker, field, node, field.dotDotDotToken ? "" : key, fail);
        }
    } else if (
        ts.isBinaryExpression(node) &&
        (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
            node.operatorToken.kind === ts.SyntaxKind.BarBarToken) &&
        node.right.kind === ts.SyntaxKind.FalseKeyword &&
        required(checker, node.left)
    ) {
        fail(node, "missing required answer treated as false");
    }
}

export function checkTargetReads(files, root = process.cwd()) {
    root = canonical(root);
    const { program, sources } = load(files, root);
    const checker = program.getTypeChecker();
    const problems = [];
    for (const source of program.getSourceFiles()) {
        if (
            !sources.has(source.fileName) &&
            (sharedPath(source.fileName) ||
                commandPath(source.fileName) ||
                program.isSourceFileFromExternalLibrary(source))
        ) {
            continue;
        }
        function fail(node, message) {
            const position = source.getLineAndCharacterOfPosition(node.getStart(source));
            problems.push(relative(root, source.fileName) + ":" + (position.line + 1) + " " + message);
        }
        const file = relative(root, source.fileName).replaceAll(sep, "/");
        function visit(node) {
            use(checker, node, fail, file, root);
            ts.forEachChild(node, visit);
        }
        visit(source);
    }
    assert.equal(problems.length, 0, problems.join("\n"));
}

// A proof operation and its point link must be appended together. Resolve the
// receiver with the same Tsonic modes as the reader gate. Several unrelated
// verifier indexes also have a mutable property named operations.
export function checkOperationWrites(files) {
    const { program, sources } = load(files, shared);
    const checker = program.getTypeChecker();
    const problems = [];
    let initializations = 0;
    let appends = 0;

    function bodyRows(expr) {
        return owners(checker, expr).some(row => row.path === "core/bodies/body" && row.name === "BodyRows");
    }

    function inspect(node) {
        const use = node.parent;
        const member = ts.findAncestor(node, ts.isFunctionLike);
        const local =
            node.expression.kind === ts.SyntaxKind.ThisKeyword &&
            member &&
            ts.isClassDeclaration(member.parent) &&
            member.parent.name?.text === "BodyRows" &&
            sharedPath(member.getSourceFile().fileName) === "core/bodies/body";
        if (
            local &&
            ts.isConstructorDeclaration(member) &&
            ts.isBinaryExpression(use) &&
            use.left === node &&
            use.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            ts.isNewExpression(use.right) &&
            use.right.expression.getText() === "Arena"
        ) {
            initializations++;
            return true;
        }
        if (!ts.isPropertyAccessExpression(use) || !ts.isCallExpression(use.parent) || use.parent.expression !== use) {
            return false;
        }
        if (use.name.text === "at" || use.name.text === "count") {
            return true;
        }
        if (local && ts.isMethodDeclaration(member) && member.name.getText() === "record" && use.name.text === "add") {
            appends++;
            return true;
        }
        return false;
    }

    for (const source of program.getSourceFiles()) {
        if (!sources.has(source.fileName)) {
            continue;
        }
        function reject(node) {
            const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
            problems.push(sharedPath(source.fileName) + ":" + line + " use BodyRows.record for proof operations");
        }
        function visit(node) {
            if (ts.isPropertyAccessExpression(node) && node.name.text === "operations" && bodyRows(node.expression)) {
                if (!inspect(node)) {
                    reject(node);
                }
            } else if (ts.isElementAccessExpression(node) && bodyRows(node.expression)) {
                const key = checker.getTypeAtLocation(node.argumentExpression);
                if (!key.isStringLiteral() || key.value === "operations") {
                    reject(node);
                }
            } else if (ts.isObjectBindingPattern(node) && bodyRows(node)) {
                for (const field of node.elements) {
                    if (field.dotDotDotToken || (field.propertyName ?? field.name).text === "operations") {
                        reject(field);
                    }
                }
            } else if (ts.isSpreadAssignment(node) && bodyRows(node.expression)) {
                reject(node);
            }
            ts.forEachChild(node, visit);
        }
        visit(source);
    }
    assert.equal(problems.length, 0, problems.join("\n"));
    assert.equal(initializations, 1, "BodyRows must initialize one operation arena");
    assert.equal(appends, 1, "BodyRows.record must have one operation append");
}

// Share the command and writer resolver with the cross-target body gate.
// Return every grant, even when its source file has already gone away.
export function targetGrants() {
    return Array.from(modules, ([path, names]) => [path, [...names]]);
}

export { load as loadReaders, moduleName, namesOf, owners, sharedPath, specifierOf };
