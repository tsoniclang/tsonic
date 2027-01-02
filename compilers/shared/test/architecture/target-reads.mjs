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
allow("base/text/digits", `digit base appendNumber numberEnd numberedName`);
allow("base/text/name-style", "pascalCase camelCase snakeCase upperSnakeCase");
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
    kindFloat32 kindFloat64 kindArray kindList kindSlice kindBlock kindUnsafeCell
    kindTask kindSequence kindAsyncSequence kindError
    kindBoolean kindString kindNever kindAbsence kindVoid kindStaticValue kindCallable
    kindUnion kindRecord kindNominal kindInterface kindApplication kindTypeConstructor numeric labelOf lengthVaries hasElements grows steps
    produces insideAt scalarDomain libraryKind convertPreserve convertIntegerModulo convertRoundInteger
    convertTruncateOrFault convertRoundFloat floating conversionRule ConversionRule`,
);
allow("types/domains/integers", "whole");
allow("types/domains/steps", "StepId");
allow(
    "types/domains/numbers",
    `widthOf signedInteger fractionOf biasOf widen16 narrow16 floatBits encodeLiteral numberIn`,
);
allow(
    "types/domains/operators",
    `faultZeroDivisor faultShiftRange faultConversionRange faultBounds faultOrder
    faultThrow modeExact modeTarget modeWrapping modeIEEE policy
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
    `InstanceKey RequirementKey OverloadKey ClosureKey DeliveryKey ExternalKey ModuleConstantKey InstanceId ClosureId BodyId DeliveryId
    ExternalId ModuleConstantId`,
);
allow("core/storage/packed", `PackedPlacement PackedField PackedProjection arrayBytes`);
allow(
    "core/storage/layout",
    `hidden resource laidOut FieldDeclaration Field ClassForm ClassLayout RecordLayout InterfaceLayout Requirement
    FieldPart ArmPart ElementsPart PayloadPart CleanupPart partType EndKind NoEnd Storage Cleanup`,
);
allow(
    "core/storage/origin",
    `roleAcknowledged roleWritten roleTransfer roleImplicitCopy roleTemporary roleArgument roleReceiver roleResult
    roleClosing roleCondition roleOmitted roleSuspension Origin OriginRole`,
);
allow("core/storage/run", "Run ProgramPool");
allow("core/storage/signature", `Definition Input CallSignature`);
allow(
    "core/operations/machine",
    `MachineTarget MachineOp ReplaceValue cloneOf projection validMachineShape validWord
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
allow("core/bodies/function", "Application Instance Closure");
allow("program/rows/boundary", `Overload External ModuleConstant ExportedAlias Entry Module Site`);
allow("program/rows/packed", `AddressDemand`);
allow(
    "program/rows/attributes",
    `AttributeMember AttributeSubject AttributeArgument Attribute Inputs Attributes attrInline attrAlign attrPacked attrCname
    attrDeprecated CoreMarker attrFunction attrClass attrRecord attrMethod attrField attrConstructor attrParameter
    AttributePlace`,
);
allow("program/rows/kernels", `KernelInstance KernelCapture KernelLaunch Kernels`);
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
allow("platform/unicode", `TextPieces createText appendText appendScalar finishText`);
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
    "Application BoundEntry ConstructorType Fields Type TypeId TypeRow TypeRange Variable Primitive ClassType InterfaceType Signature RecordType UnionType LibraryType StaticValue StaticCalculation PassingMode readPassing mutablePassing ownedPassing sameTypeId",
);
allow("types/builtins/open-numbers", "OpenNumber OpenForm OpenOperation ScalarSet");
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
allow("command/package/npm", "installed installedAt");
allow("command/package/sources", "isFile isFolder shown");
allow("command/project/answer", "Answer OmittedInput OmittedType");
allow("command/project/plan", "Entry Plan");
allow("command/project/question", "Question Use SourceType Library");
allow("command/run", "run");
allow("command/settings/exports", "readExports");
allow("command/settings/fields", "Fields");
allow("command/settings/paths", "holds within between cleaned forward");
allow("command/store/bytes", "Bytes append appendText");
allow("command/store/place", "Place");
allow("command/store/store", "Files Inputs Store");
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
// Body positions are local to a sealed selection. Readers can match its
// alternatives, but never import the builder, proof input or publication index.
allow(
    "core/bodies/structure",
    `BodyStamp StatementRef ExpressionRef BindingRef ScopeRef Occurrence Point Enter SelectPlace Observe
    Check Convert Acquire Activate Handoff Invoke Install Test Request Deliver Suspend Resume Close
    Leave Complete ProofOnly Phase samePoint sameNode`,
);
allow(
    "core/bodies/expressions",
    `Literal Read Field Member SharedField ArmValue Element ThroughLoan Projection TypeTest Cast Scalar
    Negate Compare Prefix ArmInstalls Conditional ShortCircuit Coalesce Initializer AppendRange FieldGroup
    ConstructionPart Construct Fill Interpolate FunctionValue Call Start Wait ExpressionKind`,
);
allow(
    "core/bodies/statements",
    `Sequence Evaluate Declare Part Destructure PatternCheck PatternDelivery StoreCondition StoreOperand Store Update Split Branch Arm
    Choose Loop Elements Scalars Cursor Producer Protocol Traversal Handler Protected ProtectedOffers ReturnValue
    ThrowValue BreakLoop ContinueLoop CloseBody Offer StatementKind`,
);
allow(
    "program/targets/control/events",
    `Computed SymbolicLiteral FieldPath SavedIndex ArmPath Deref Component Location Separation Support CopyValue MoveValue Lend SelectOnly
    Access ItemDelivery Immediate Deferred Simultaneous Activation Use Normal ReturnResult Raise BreakTo
    ContinueAt Closing Reason Pending CatchAt FinalizeAt Finish Arrival Waiting Context Guard Change FrameVacant FrameOccupied FrameOccupancy
    EntryKey Departure Impossible Path ContinueHere Outcome Outcomes Proven AlwaysCheck TestOnly
    BoundPolicy BoundCheck SiteCheck MeasuredLength Event ValueDelivery ErrorDelivery RequestDelivery ExhaustedDelivery Delivery
    Resumption ImmediateProducer Suspension`,
);
allow(
    "program/targets/control/bodies",
    `Host Device Domain Ordinary Task SequenceBody AsyncSequence ConstructorBody Form Definition Result
    Executor Environment Implicit ReturnConvention Signature DispatchSlot Callable Declared Calculation PublishedExpression Target
    CallbackSupplier Invocation instanceTarget Statement Forward Submissions Expression Storage Binding TaskLoss
    SelectedBody Emission Signal Disposition signalCompleted signalFailed signalLeft signalYes signalNo
    signalExhausted signalClosed signalReplacement writtenSignal nativeSignal impossibleSignal`,
);
allow(
    "program/targets/control/cleanup",
    `PassOn EnterCleanup Handler Failure NoWork OrderedStart GeneralRef StepRef Arrive Entry Guarded
    EndValue InstallValue EndRange EndOffer ReleaseStorage End Install Work Action Step InitialFlag
    OrderedEnd Ordered General Region Cleanup NativeGroup sameResidual`,
);

allow("program/rows/comments", "SourceComment CommentGroup");
allow("program/rows/program", "Assembly Program SourceSite StaticContract StaticMember DeclaredField");
allow("program/rows/body-list", "BodyList");
allow("program/rows/kernel-checks", "KernelPlan FeatureUse FeatureGuard KernelAccess FeatureTest CaptureField");
allow(
    "program/targets/publication/select",
    "select selectWithFrameStorage Selection FieldExtraction UnionSuppliers UnionSupply SelectionIssue Choice ById ByName Demand Subject Source Entry SelectedKernels DeviceCapture DeviceEnvironment DeviceSupplier",
);
allow("program/targets/selection/loan-suppliers", "fieldSuppliers FieldSuppliers WholeSupplier LentSlot");
allow("program/loans/place", "LentField");
allow("program/targets/selection/counting", "CountedLoop");
allow(
    "program/targets/selection/suggestions",
    `Suggestion ValueRole armNames fieldNames elementNames
    valueRole resultRole argumentRole receiverRole savedReceiverRole captureRole capturedReceiverRole
    environmentRole callbackRole groupRole indexRole sequenceRole conditionRole branchRole previousRole
    nextRole fieldRole errorRole liveRole`,
);
allow("program/targets/selection/facts", "Facts");
allow("program/targets/selection/dispatch", "Dispatch CallableLink");
allow("program/targets/supply", "Supply");
allow("program/targets/selection/ends", "SelectedEnds");
allow("program/targets/selection/storage", "StorageNeeds");
allow(
    "program/types/type-contents",
    `TypeContents TypeEdge PartPath activeType optionalPayload bindingType releasedElement copiedHandle
    FieldPart ArmPart ArgumentPart DeliveryPart InputPart ResultPart ImplementationPart CapturePart`,
);
allow("program/loans/flow", "LoanFlow");
allow("program/targets/selection/failures", "Failures");
allow("program/rows/demand", "DemandIndex");
allow("program/types/outside", "Outside");
allow("program/types/public-names", "TypeNames");
allow("program/targets/refusal", "unsupported siteOf Refusal SourceSite");
allow("program/targets/releasing", "Releasing");
allow("program/targets/arrows", "independent");
allow("program/targets/definitions", "Definitions Formal");
allow(
    "program/targets/needs/need",
    `NeedId RequirementId FieldSite HeadSite ExitSite Site overloadSelector overloadSubject baseSubject
    Call Operate Copy End Lend Constant Shape Choice Fact Need Rule Rules Native Parameter Answer Remapped Subject Requirement`,
);
allow("program/targets/needs/sites", "Question Needs");
allow("program/targets/needs/range", "effectNever effectAlways effectDiffers Contract CallRange Range Provider");
allow(
    "program/targets/needs/answers",
    "Part Supply Language Terms FromCaller FromTerm Built Supplied Unreachable TestAnswer Supplier",
);
allow("program/targets/needs/carry", "Requirements");
allow("program/targets/needs/evaluations", "Evaluations Evaluation Evaluated ExcludedValue EvaluationUse");
allow("program/targets/needs/members", "MemberForms Member Members");
allow("program/targets/needs/groups", "Groups");
allow(
    "program/targets/needs/supply",
    "AsWritten ByParameter Fixed Form EndEffects WrittenDefinition WrittenDefinitions",
);
allow("program/targets/external-forms", "ExternalForms");
allow("program/targets/family-loans", "applicationLoan");
allow("program/targets/families", "SharedShape ShapeParameter");
allow("program/targets/parameters/subject", "Subject routineSubject classSubject");
allow("program/targets/parameters/dependence", "Dependence Needs");
allow("program/targets/parameters/uses", "ValueUses movesValue copiesWhole copiesPart typedText typedEquality");

// The command has its own roots. The platform declarations come from the host.
export function targetSources() {
    return [...modules.keys()].map(path => path + ".ts").filter(path => existsSync(resolve(shared, path)));
}

const policyInterfaces = words("program/targets/needs/answers.Language program/targets/needs/members.MemberForms");
const policyConstructors =
    words(`program/targets/needs/need.Site program/targets/needs/need.Rules program/targets/needs/need.Native program/targets/needs/need.Parameter
    program/targets/needs/answers.Part program/targets/needs/carry.Requirements
    program/targets/needs/members.Members program/targets/needs/supply.WrittenDefinitions`);
const constructible = words(
    "PackedProjection ById ByName Host Device BindingRef Refusal SourceSite NativeSlots Releasing Supply Definitions ExternalForms Dependence Needs ValueUses",
);
// Part 24 also grants read-only field types. Use the declaring path here.
// This gives no additional imports from the modules behind a selection.
const fieldTypes = new Map([
    ["names/declarations/core.WrappingOperator", words("operator")],
    ["source/facts.BoundedInput", words("same")],
    ["source/facts.HiddenStorage", words("present stored pending")],
    ["program/rows/program.Refusal", words("code message site related")],
    ["program/rows/comments.CommentGroup", words("blankBefore items")],
    ["program/rows/comments.SourceComment", words("doc trailing lines")],
    ["program/rows/program.LocalSpelling", words("text renamed")],
    ["program/rows/program.SourceSite", words("source instance start end")],
    ["program/rows/demand.Demand", words("subject reason origin home source body")],
    ["program/rows/demand.Source", words("origin position")],
    ["program/targets/definitions.OperationSites", words("ends copies comparisons calls")],
    ["program/targets/control/bodies.Narrowing", words("decision taken")],
    ["program/targets/selection/facts.ById", words("entry")],
    ["program/targets/selection/facts.ByName", words("root name")],
    ["program/targets/selection/facts.SelectionIssue", words("position reason site related")],
    ["program/targets/selection/demand.DeviceSupplier", words("layout invocation")],
    ["program/targets/selection/demand.DeviceEnvironment", words("closure fields")],
    ["program/targets/selection/demand.DeviceCapture", words("type mode layout")],
    ["program/rows/demand.UseSite", words("origin home source body")],
    [
        "program/targets/selection/demand.SelectedKernels",
        words("hosts launches devices additionalHosts hostNumber hostInstance deviceNumber environments"),
    ],
]);

const fields = new Map([
    ["types/rows/type-rows.BoundEntry", words("position depth")],
    ["types/rows/type-rows.Fields", words("record")],
    ["ArmPath", words("type")],
    ["program/targets/control/bodies.Result", words("type mode origins")],
    [
        "program/targets/control/bodies.Storage",
        words(`addressRequired replacesInput sharedCell captured conditional partial
        movesOutOfCapture suspended escapes directCallOnly readOnlyInput support list requiresBacking`),
    ],
    ["ValueRole", words("names")],
    ["Suggestion", words("count authored words")],
    ["NativeSlots", words("explicitReceiver")],
    ["Driver", words("start install frame report executor host claim")],
    ["Failures", words("body value requirement")],
    ["LoanFlow", words("crossings")],
    ["Assembly", words("program")],
    [
        "Selection",
        words(
            "facts body environment constantLoanEscapes frameCircle independentField independentInput fieldExtraction fieldNeedsPlace armNeedsPlace unions",
        ),
    ],
    ["OverloadKey", words("member signature actuals")],
    ["Computed", words("type at")],
    ["SymbolicLiteral", words("value install same")],
    ["ScalarSet", words("member contains")],
    ["SharedShape", words("name origin parameters pattern argument")],
    ["ShapeParameter", words("type name")],
    ["Subject", words("routine owner offset count actual position alias plain names mark")],
    ["Dependence", words("first at refused none chosen asked")],
    ["program/targets/parameters/dependence.Needs", words("mark close hide marked refuses hides")],
    ["program/targets/needs/sites.Needs", words("at of here count test inputs")],
    ["program/targets/needs/members.Members", words("at count number asked bound answers providers")],
    ["program/targets/needs/members.Member", words("need contract declaration word")],
    [
        "program/targets/needs/carry.Requirements",
        words(
            "evaluations evaluationCount evaluationAt declared need at groups terms test direct supplied range providers answer answers of instance type supply check functionBody",
        ),
    ],
    ["program/targets/needs/evaluations.Evaluations", words("at entry count position")],
    ["program/targets/needs/evaluations.EvaluationUse", words("site arguments")],
    ["program/targets/needs/evaluations.Evaluation", words("value parameters rows")],
    ["program/targets/needs/evaluations.Evaluated", words("application actuals result")],
    ["program/targets/needs/evaluations.ExcludedValue", words("site")],
    ["program/targets/needs/answers.Terms", words("term find at")],
    ["program/targets/needs/answers.Supply", words("form parts")],
    ["program/targets/needs/groups.Groups", words("body instance source type external members count")],
    ["ValueUses", words("given formed returned collect")],
    ["FieldExtraction", words("taken ended unknown")],
    ["UnionSuppliers", words("input result binding capture field narrowerSources")],
    ["UnionSupply", words("whole moved copied lent narrower unknown escapes")],
    ["Emission", words("handle labels check")],
    ["Signal", words("outcome replacing")],
    ["Disposition", words("")],
    [
        "Dispatch",
        words(
            "count callable callableCount supplierType seenType deliveryCount deliveryId deliveryType interfaceCount interfaceSupplier interfaceSeen",
        ),
    ],
    ["CallableLink", words("type supplier")],
    ["Supply", words("at repeated")],
    [
        "Facts",
        words(`entries demand index contents bodies loans outside dispatch failures ends names kernels attributes driver
        needsProgramThread needsExecutor needsExecutorExternal needsExecutorValue needsExecutorRequirement needsExecutorRelease indirectCaller
        endWork environmentFree hasDuty providerIssue`),
    ],
    ["Instance", words("origin module name application signature")],
    ["Closure", words("type owner origin signature")],
    ["BodyList", words("instances count instance closure identity")],
    ["KernelInstance", words("body methodSite")],
    ["KernelLaunch", words("input kernel entry captures plan devices")],
    ["KernelCapture", words("position type use")],
    ["Kernels", words("hosts devices launches kernelInput deviceOnly")],
    ["SelectedEnds", words("environmentFree visible")],
    [
        "TypeContents",
        words(
            `first next edge reads changes containsLoan functions interfaces finish visible hookThrows throws group hasRestrictedField hasExplicitHook named owned exposure`,
        ),
    ],
    ["CallbackExecutor", words("fresh")],
    ["SourceType", words("instance module exported")],
    ["DemandIndex", words("body entry external constant constantCount constantAt delivery ownsDelivery release")],
    ["ThreadPromise", words("count parameter capability")],
    [
        "Program",
        words(`generic sourceOwner contract hasEvidence cloneMethod parameterName main driverRoots driverModule packed addressCount address at entry alias attributes kernels aliases site comments position name importName types modules module instances instance closure closures entries
        constant constants component value values delivery deliveries externals external input field fieldsOf classForm classLayout recordLayout
        interfaceLayout requirement requirementAt part cleanup copies implicit threadPromise sendable shareable callableOnce threadQualified threadBound`),
    ],
    ["PackedPlacement", words("type cap count at field alignment size stride")],
    [
        "Types",
        words(`binding nominalOwner nativeKey constructorInfo staticValue staticDomain scalars scalarBases at count open carrier applied argument arguments typeKind kind storageKind representation element extent parameterCount parameterAt parameterAccess parameterType resultType
        resultBinding resultBindingId name fixed length alternative alternativeCount argumentCount hiddenArgument fieldName fieldPosition fieldAccess member memberCount size withoutAbsence`),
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
        // An otherwise unused parameter still distinguishes Id<InstanceKey>
        // from Id<ClosureKey> when a type test excludes one alternative.
        const parameters = row.typeParameters?.map(item => item.name.text).join(", ") ?? "";
        text += file.text.slice(start, row.members.pos) + `private readonly __identity: [${parameters}];`;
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
function owners(checker, expr, construction = false) {
    let type = checker.getNonNullableType(checker.getTypeAtLocation(expr));
    // Type-only imports have no value type in a new expression or class extends clause.
    // Retain the declaration for the access check even on an ill-typed target.
    if (construction && ts.isIdentifier(expr) && type.flags & ts.TypeFlags.Any) {
        const symbol = checker.resolveName(expr.text, expr, ts.SymbolFlags.Type, false);
        if (symbol) {
            type = checker.getDeclaredTypeOfSymbol(
                symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol,
            );
        }
    }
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
function freshLocal(checker, expr, name, registering = false) {
    if ((!registering && !constructible.has(name)) || !ts.isIdentifier(expr)) {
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

function localBuilder(checker, expr, path, name, key) {
    const collect = path === "program/targets/parameters/uses" && name === "ValueUses" && key === "collect";
    const needs =
        path === "program/targets/parameters/dependence" &&
        name === "Needs" &&
        (key === "mark" || key === "close" || key === "hide");
    const registering = path === "program/targets/needs/need" && name === "Rules" && key === "add";
    return (collect || needs || registering) && freshLocal(checker, expr, name, registering);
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
        const permitted = fields.get(path + "." + name) ?? fields.get(name);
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
            !(
                path === "program/targets/control/bodies" &&
                name === "Emission" &&
                (key === "handle" || key === "labels")
            ) &&
            !localBuilder(checker, expr, path, name, key) &&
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
        for (const { path, name } of owners(checker, node.expression, true)) {
            if (
                !path.startsWith("base/") &&
                !path.startsWith("platform/") &&
                !constructible.has(name) &&
                !policyConstructors.has(path + "." + name) &&
                !(
                    policyInterfaces.has(path + "." + name) &&
                    ts.isExpressionWithTypeArguments(node) &&
                    ts.isHeritageClause(node.parent) &&
                    node.parent.token === ts.SyntaxKind.ImplementsKeyword
                )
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
