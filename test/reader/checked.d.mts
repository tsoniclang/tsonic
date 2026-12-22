import type {
    ArgumentAccess, ArithmeticPolicy, BranchOutcome, CallArgument, CallReceiver, CallableAccess, ChildRange,
    ConstantKind, ContextRange, ContextRef, ConversionRule, CoreKind, CoreRef, DeclarationRange, DeclarationRef,
    EntryRange, EntryRef, ExitKind, ExitRange, ExternalContract, FunctionKind, IndexMode, InvocationEndpoint,
    LiveRole, ModuleRange, ModuleRef, NodeKind, NodeRef, NumericKind, NumericOperator, OriginShape, PlacePart,
    Read, ReceiverAccess, ReleaseKind, ReleaseRole, ResourceOperation, ResultAccess, RootKind, ScopeRef,
    SourceUnit, Span, StandardModule, ThreadCapability, TransferCapability, TypeKind, TypeRef, UseKind, origins,
    owned, uint32,
} from "./client.mjs";

export class CheckedConstant {
    private constructor();
    private readonly owner: void;
    kind(): ConstantKind;
    type(): TypeRef;
    text(): string;
    boolean(): boolean;
    high(): uint32;
    low(): uint32;
    index(): uint32;
    count(): uint32;
    at(position: owned<uint32>): CheckedConstant;
}

export class CheckedCore {
    private constructor();
    private readonly owner: void;
    name(): string;
    module(): StandardModule;
    kind(): CoreKind;
    domain(): NumericKind;
}

export class CheckedDeclaration {
    private constructor();
    private readonly owner: void;
    module(): ModuleRef;
    definition(): NodeRef;
    functionKind(): FunctionKind;
    external(): ExternalContract | null;
    declaredType(): TypeRef;
    fieldAccess(): ResultAccess;
    typeParameterCount(): uint32;
    typeParameter(position: owned<uint32>): NodeRef;
    containingDeclaration(): DeclarationRef | null;
    isPrivate(): boolean;
    isReadonlyField(): boolean;
    decorator(): NodeRef | null;
    nameNode(): NodeRef;
    name(): string;
    exported(): boolean;
    resultType(): TypeRef;
}

export class CheckedEntry {
    private constructor();
    private readonly owner: void;
    name(): string;
    declaration(): DeclarationRef;
    functionNode(): NodeRef;
    body(): NodeRef;
    scope(): ScopeRef;
    context(): ContextRef;
    callableType(): TypeRef;
    resultType(): TypeRef;
    typeArgumentCount(): uint32;
    typeArgument(position: owned<uint32>): TypeRef;
    containingType(): TypeRef | null;
}

export class CheckedExit {
    private constructor();
    private readonly owner: void;
    kind(): ExitKind;
    source(): NodeRef;
    block(): NodeRef;
    scope(): ScopeRef;
    context(): ContextRef;
}

export class CheckedInterfaceDelivery {
    private constructor();
    private readonly owner: void;
    sourceType(): TypeRef;
    interfaceType(): TypeRef;
    claimHead(): NodeRef;
    access(): ReceiverAccess;
    closed(): boolean;
    slotCount(): uint32;
    requirementAt(slot: owned<uint32>): DeclarationRef;
    implementationAt(slot: owned<uint32>): EntryRef;
}

export class CheckedLink {
    private constructor();
    private readonly owner: void;
    standardModule(): StandardModule | null;
    source(): ModuleRef;
    typeCore(): CoreRef | null;
    valueCore(): CoreRef | null;
    typeDeclaration(): DeclarationRef | null;
    valueCount(): uint32;
    valueAt(position: owned<uint32>): DeclarationRef;
}

export class CheckedNode {
    private constructor();
    private readonly owner: void;
    kind(): NodeKind;
    span(): Span;
    functionModifier(): Span | null;
    children(): ChildRange;
    exported(): boolean;
    stringValue(): string;
    name(): string;
}

export class CheckedProgram {
    private constructor();
    private readonly owner: void;
    root(): CheckedRoot;
    modules(): ModuleRange;
    source(module: ModuleRef): origins<Read<SourceUnit>, this>;
    link(reference: NodeRef): origins<Read<CheckedLink>, this>;
    core(reference: CoreRef): Read<CheckedCore>;
    declarations(): DeclarationRange;
    declaration(reference: DeclarationRef): origins<Read<CheckedDeclaration>, this>;
    implementation(head: NodeRef, requirement: DeclarationRef): Read<DeclarationRef>;
    type(reference: TypeRef): origins<Read<CheckedType>, this>;
    entries(): EntryRange;
    entry(reference: EntryRef): origins<Read<CheckedEntry>, this>;
    contexts(reference: NodeRef): origins<Read<ContextRange>, this>;
    use(node: NodeRef, context: ContextRef): origins<Read<CheckedUse>, this>;
    exits(scope: ScopeRef, context: ContextRef): origins<Read<ExitRange>, this>;
}

export class CheckedRoot {
    private constructor();
    private readonly owner: void;
    kind(): RootKind;
    module(): ModuleRef;
    entry(): EntryRef;
    libraryCount(): uint32;
    libraryModule(position: owned<uint32>): ModuleRef;
}

export class CheckedType {
    private constructor();
    private readonly owner: void;
    kind(): TypeKind;
    fieldCount(): uint32;
    fieldAt(position: owned<uint32>): DeclarationRef;
    fieldType(position: owned<uint32>): TypeRef | null;
    requiresFinish(): boolean;
    dropHook(): DeclarationRef | null;
    dropEntry(): EntryRef | null;
    nominalCapability(): TransferCapability;
    requiresThreadCapability(requirement: ThreadCapability): boolean;
    variableCapability(): TransferCapability | null;
    staticDomain(): TypeRef | null;
    staticBoolean(): boolean;
    staticLow(): uint32;
    staticHigh(): uint32;
    constructorArity(): uint32;
    constructorDeclaration(): DeclarationRef;
    applicationHead(): TypeRef;
    selfOwner(): DeclarationRef;
    nominalDeclaration(): DeclarationRef;
    typeArgumentCount(): uint32;
    typeArgument(position: owned<uint32>): TypeRef;
    variableOwner(): DeclarationRef;
    variablePosition(): uint32;
    parameterCount(): uint32;
    parameterAccess(position: uint32): ArgumentAccess;
    parameterType(position: owned<uint32>): TypeRef;
    alternativeCount(): uint32;
    alternative(position: owned<uint32>): TypeRef;
    resultAccess(): ResultAccess;
    originCount(): uint32;
    originAccess(position: uint32): ResultAccess;
    originShape(position: uint32): OriginShape;
    originInputDepth(position: uint32): uint32 | null;
    originCarried(position: uint32): boolean;
    originParameter(position: uint32): uint32 | null;
    originFieldCount(position: uint32): uint32;
    originField(position: owned<uint32>, depth: owned<uint32>): DeclarationRef;
    resultType(): TypeRef;
}

export class CheckedUse {
    private constructor();
    private readonly owner: void;
    kind(): UseKind;
    node(): NodeRef;
    context(): ContextRef;
    core(): CoreRef | null;
    presentType(): TypeRef;
    matchedType(): TypeRef;
    remainingType(): TypeRef;
    patternType(): TypeRef;
    operator(): NumericOperator;
    operandDomain(): NumericKind;
    arithmeticPolicy(): ArithmeticPolicy;
    staticParameter(): TypeRef;
    constant(): CheckedConstant;
    literalHigh(): uint32;
    literalLow(): uint32;
    conversionRule(): ConversionRule;
    localAccess(): ResultAccess;
    local(): NodeRef;
    indexMode(): IndexMode;
    constantIndex(): uint32;
    storageType(): TypeRef;
    loopInitializer(): NodeRef | null;
    loopTest(): NodeRef | null;
    loopStep(): NodeRef | null;
    loopBody(): NodeRef;
    jumpTarget(): NodeRef;
    branchOutcome(): BranchOutcome;
    catchReachable(): boolean;
    finallyReachable(): boolean;
    resumesPendingExit(): boolean;
    continuesNormally(): boolean;
    interfaceDelivery(): CheckedInterfaceDelivery | null;
    interfaceType(): TypeRef;
    endpoint(): InvocationEndpoint;
    requirementHead(): NodeRef | null;
    callableAccess(): CallableAccess;
    exclusiveCallableCount(): uint32;
    exclusiveCallableAt(index: owned<uint32>): NodeRef;
    receiverAccess(): CallReceiver;
    receiver(): NodeRef | null;
    initializer(): DeclarationRef | null;
    declaration(): DeclarationRef;
    callableType(): TypeRef;
    callee(): NodeRef;
    resourceOperation(): ResourceOperation;
    payloadGuard(): NodeRef | null;
    acknowledgement(): NodeRef | null;
    typeArgumentCount(): uint32;
    typeArgument(position: owned<uint32>): TypeRef;
    argumentCount(): uint32;
    captureCount(): uint32;
    captureRoot(position: owned<uint32>): NodeRef;
    captureSite(position: owned<uint32>): NodeRef;
    captureStorage(position: owned<uint32>): TypeRef;
    captureDepth(position: uint32): uint32;
    captureGrant(position: uint32): ReceiverAccess;
    captureWrites(position: uint32): boolean;
    captureUseCount(): uint32;
    captureOccurrence(position: owned<uint32>): NodeRef;
    captureSlot(position: uint32): uint32;
    copiesResult(): boolean;
    fieldInstallation(): ResultAccess;
    fieldAccess(): ResultAccess;
    originArgument(position: owned<uint32>): NodeRef;
    argumentAt(slot: owned<uint32>): NodeRef;
    receiverPlace(): PlacePart;
    updatePlace(): PlacePart;
    argumentPlace(slot: uint32): PlacePart;
    reachesSuspension(): boolean;
    liveCount(): uint32;
    liveSource(position: owned<uint32>): NodeRef;
    liveRole(position: uint32): LiveRole;
    releaseKind(): ReleaseKind | null;
    releaseRole(): ReleaseRole;
    releaseStorage(): TypeRef;
    releaseRegion(): NodeRef;
    requiresIndependentStorage(): boolean;
    argumentAccess(slot: uint32): CallArgument;
    entry(): EntryRef;
    parameterPosition(): uint32 | null;
    type(): TypeRef;
    scope(): ScopeRef;
}
