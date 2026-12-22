import { type PassingMode, type Partition, type TypeId } from "../types/type-rows.js";
import type { NumericDomain } from "../names/standard.js";
import { actBranch, actClassQualifier, actClosure, actCoalesce, actComptime, actComptimeTarget, actConstantRead,
    actConstruct, actConversionTarget, actConvert, actCopyTarget, actExplicitCopy, actExplicitMove,
    actExternalCall, actFinFrom, actFixedArrayElements, actFixedArrayZero, actMethodCall, actModuleConstant,
    actMoveClosure, actMoveTarget, actNumeric, actPatternTarget, actResourceBuild, actResourceCall,
    actResourceTarget, actSourceCall, actStaticRead, actTry, actTypeTest, actValueCall, codeArithmetic,
    codeArrayName, codeArrowParameter, codeArrowParameterName, codeAwait, codeBranch, codeBreak,
    codeCatchParameter, codeCheckOverflow, codeClassQualifier, codeClosure, codeCoalesce, codeCompound,
    codeComptime, codeComptimeTarget, codeConditional, codeConditionalFieldWrite, codeConstantRead, codeConstruct,
    codeContinue, codeConversionTarget, codeConvert, codeCopyTarget, codeExplicitCopy, codeExplicitMove,
    codeExternalCall, codeExternalValue, codeFieldPlace, codeFieldRead, codeFinFactory, codeFinFrom,
    codeFixedArrayElements, codeFixedArrayZero, codeFunctionTarget, codeIndexPlace, codeIndexRead, codeMethodCall,
    codeMethodName, codeMethodTarget, codeModuleConstant, codeMoveClosure, codeMoveTarget, codeNumeric,
    codeOperatorCall, codeOperatorUpdate, codeOrElse, codeOverflowTarget, codeParameterRead, codePatternTarget,
    codePayloadCopy, codePayloadRead, codeReplaceField, codeReplaceLocal, codeReplaceParameter, codeResourceBuild,
    codeResourceCall, codeResourceTarget, codeSourceCall, codeStaticRead, codeTry, codeTypeTest, codeUnsafe,
    codeUnsafeTarget, codeValueCall, codeYield, type ActionKind } from "./action-kinds.js";
import type { BranchOutcome, ExitReason } from "./control.js";
import { createList, popRow, rowCount, type List } from "../platform/list.js";
import type { ResultMode } from "../types/origins.js";
import type { ConstantValue } from "../types/value.js";
import type { Place } from "./places.js";
import { type Environment } from "../types/environments.js";
import type { CoreDeclaration, CoreId } from "../names/core.js";
import { type DeclarationId } from "../names/declaration.js";
import { type NodeId } from "../syntax/node.js";
import type { ArithmeticPolicy } from "../types/operators.js";
import type { NumericOperator, SlotOperator } from "../syntax/operators.js";
import { Error, type borrow, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";
import { type Action, Column, record } from "./action-columns.js";
import { jumpKind, Suspension, Jump, Conditional, Coalesce, Protection, type Branch } from "./flow-actions.js";
import { StaticRead, type ComptimeTarget, Comptime, ModuleConstant, ConstantRead, Closure, ArrowInput, LocalAction,
    IndexSelection, FieldSelection, FieldAction, type Initializer, ResourceBuild, type ResourceTarget, ResourceCall,
    PayloadSelection, ArrayBuild, type CollectionHead, type FinFrom, type MoveTarget, ExplicitMove, MoveClosure,
    type CopyTarget, ExplicitCopy, type ConversionTarget, Conversion, UnsafeAction } from "./storage-actions.js";
import { type MethodSelection, MethodCall, Construction, SlotCall, Arithmetic, OverflowAction, NumericAction,
    ClassQualifier, ParameterAccess, type NamedFunction, type PatternTarget, TypeTest, ExternalCall, SourceCall,
    type ValueCall } from "./call-actions.js";

export type NumericColumn = Column<NumericAction, codeNumeric, codeNumeric>;

export class Actions {
    private history: List<ActionKind>;
    staticRead: Column<StaticRead, codeStaticRead, codeStaticRead>;
    comptimeTarget: Column<ComptimeTarget, codeComptimeTarget, codeComptimeTarget>;
    comptime: Column<Comptime, codeComptime, codeComptime>;
    constant: Column<ModuleConstant, codeModuleConstant, codeModuleConstant>;
    constantRead: Column<ConstantRead, codeConstantRead, codeConstantRead>;
    jump: Column<Jump, codeBreak, codeContinue>;
    qualifier: Column<ClassQualifier, codeClassQualifier, codeClassQualifier>;
    slot: Column<SlotCall, codeOperatorCall, codeOperatorUpdate>;
    coalesce: Column<Coalesce, codeCoalesce, codeCoalesce>;
    conditional: Column<Conditional, codeConditional, codeOrElse>;
    test: Column<TypeTest, codeTypeTest, codeTypeTest>;
    patternTarget: Column<PatternTarget, codePatternTarget, codePatternTarget>;
    suspension: Column<Suspension, codeAwait, codeYield>;
    resource: Column<ResourceBuild, codeResourceBuild, codeResourceBuild>;
    resourceTarget: Column<ResourceTarget, codeResourceTarget, codeResourceTarget>;
    resourceCall: Column<ResourceCall, codeResourceCall, codeResourceCall>;
    payload: Column<PayloadSelection, codePayloadRead, codePayloadCopy>;
    array: Column<ArrayBuild, codeFixedArrayZero, codeFixedArrayElements>;
    collection: Column<CollectionHead, codeArrayName, codeFinFactory>;
    finFrom: Column<FinFrom, codeFinFrom, codeFinFrom>;
    branch: Column<Branch, codeBranch, codeBranch>;
    protection: Column<Protection, codeTry, codeTry>;
    copyTarget: Column<CopyTarget, codeCopyTarget, codeCopyTarget>;
    explicitCopy: Column<ExplicitCopy, codeExplicitCopy, codeExplicitCopy>;
    moveTarget: Column<MoveTarget, codeMoveTarget, codeMoveTarget>;
    explicitMove: Column<ExplicitMove, codeExplicitMove, codeExplicitMove>;
    local: Column<LocalAction, codeCatchParameter, codeReplaceLocal>;
    methodCall: Column<MethodCall, codeMethodCall, codeMethodCall>;
    method: Column<MethodSelection, codeMethodTarget, codeMethodName>;
    construction: Column<Construction, codeConstruct, codeConstruct>;
    fieldWrite: Column<FieldAction, codeConditionalFieldWrite, codeReplaceField>;
    index: Column<IndexSelection, codeIndexRead, codeIndexPlace>;
    field: Column<FieldSelection, codeFieldRead, codeFieldPlace>;
    arithmetic: Column<Arithmetic, codeArithmetic, codeCompound>;
    overflow: Column<OverflowAction, codeOverflowTarget, codeCheckOverflow>;
    number: NumericColumn;
    parameter: Column<ParameterAccess, codeParameterRead, codeReplaceParameter>;
    named: Column<NamedFunction, codeExternalValue, codeFunctionTarget>;
    sourceCall: Column<SourceCall, codeSourceCall, codeSourceCall>;
    externalCall: Column<ExternalCall, codeExternalCall, codeExternalCall>;
    unsafe: Column<UnsafeAction, codeUnsafe, codeUnsafeTarget>;
    valueCall: Column<ValueCall, codeValueCall, codeValueCall>;
    conversionTarget: Column<ConversionTarget, codeConversionTarget, codeConversionTarget>;
    conversion: Column<Conversion, codeConvert, codeConvert>;
    arrow: Column<ArrowInput, codeArrowParameter, codeArrowParameterName>;
    closure: Column<Closure, codeClosure, codeClosure>;
    moveClosure: Column<MoveClosure, codeMoveClosure, codeMoveClosure>;

    constructor() {
        this.history = createList<ActionKind>();
        this.staticRead = new Column<StaticRead, codeStaticRead, codeStaticRead>();
        this.comptimeTarget = new Column<ComptimeTarget, codeComptimeTarget, codeComptimeTarget>();
        this.comptime = new Column<Comptime, codeComptime, codeComptime>();
        this.constant = new Column<ModuleConstant, codeModuleConstant, codeModuleConstant>();
        this.constantRead = new Column<ConstantRead, codeConstantRead, codeConstantRead>();
        this.jump = new Column<Jump, codeBreak, codeContinue>();
        this.qualifier = new Column<ClassQualifier, codeClassQualifier, codeClassQualifier>();
        this.slot = new Column<SlotCall, codeOperatorCall, codeOperatorUpdate>();
        this.coalesce = new Column<Coalesce, codeCoalesce, codeCoalesce>();
        this.conditional = new Column<Conditional, codeConditional, codeOrElse>();
        this.test = new Column<TypeTest, codeTypeTest, codeTypeTest>();
        this.patternTarget = new Column<PatternTarget, codePatternTarget, codePatternTarget>();
        this.suspension = new Column<Suspension, codeAwait, codeYield>();
        this.resource = new Column<ResourceBuild, codeResourceBuild, codeResourceBuild>();
        this.resourceTarget = new Column<ResourceTarget, codeResourceTarget, codeResourceTarget>();
        this.resourceCall = new Column<ResourceCall, codeResourceCall, codeResourceCall>();
        this.payload = new Column<PayloadSelection, codePayloadRead, codePayloadCopy>();
        this.array = new Column<ArrayBuild, codeFixedArrayZero, codeFixedArrayElements>();
        this.collection = new Column<CollectionHead, codeArrayName, codeFinFactory>();
        this.finFrom = new Column<FinFrom, codeFinFrom, codeFinFrom>();
        this.branch = new Column<Branch, codeBranch, codeBranch>();
        this.protection = new Column<Protection, codeTry, codeTry>();
        this.copyTarget = new Column<CopyTarget, codeCopyTarget, codeCopyTarget>();
        this.explicitCopy = new Column<ExplicitCopy, codeExplicitCopy, codeExplicitCopy>();
        this.moveTarget = new Column<MoveTarget, codeMoveTarget, codeMoveTarget>();
        this.explicitMove = new Column<ExplicitMove, codeExplicitMove, codeExplicitMove>();
        this.local = new Column<LocalAction, codeCatchParameter, codeReplaceLocal>();
        this.methodCall = new Column<MethodCall, codeMethodCall, codeMethodCall>();
        this.method = new Column<MethodSelection, codeMethodTarget, codeMethodName>();
        this.construction = new Column<Construction, codeConstruct, codeConstruct>();
        this.fieldWrite = new Column<FieldAction, codeConditionalFieldWrite, codeReplaceField>();
        this.index = new Column<IndexSelection, codeIndexRead, codeIndexPlace>();
        this.field = new Column<FieldSelection, codeFieldRead, codeFieldPlace>();
        this.arithmetic = new Column<Arithmetic, codeArithmetic, codeCompound>();
        this.overflow = new Column<OverflowAction, codeOverflowTarget, codeCheckOverflow>();
        this.number = new Column<NumericAction, codeNumeric, codeNumeric>();
        this.parameter = new Column<ParameterAccess, codeParameterRead, codeReplaceParameter>();
        this.named = new Column<NamedFunction, codeExternalValue, codeFunctionTarget>();
        this.sourceCall = new Column<SourceCall, codeSourceCall, codeSourceCall>();
        this.externalCall = new Column<ExternalCall, codeExternalCall, codeExternalCall>();
        this.unsafe = new Column<UnsafeAction, codeUnsafe, codeUnsafeTarget>();
        this.valueCall = new Column<ValueCall, codeValueCall, codeValueCall>();
        this.conversionTarget = new Column<ConversionTarget, codeConversionTarget, codeConversionTarget>();
        this.conversion = new Column<Conversion, codeConvert, codeConvert>();
        this.arrow = new Column<ArrowInput, codeArrowParameter, codeArrowParameterName>();
        this.closure = new Column<Closure, codeClosure, codeClosure>();
        this.moveClosure = new Column<MoveClosure, codeMoveClosure, codeMoveClosure>();
    }

    // Preparation of a constructor precedes its operands. Publishing the
    // decision follows them. Undo payloads in reverse preparation order.
    commit(this: mut<Actions>): void {
        while (rowCount(this.history) !== 0) popRow(this.history);
    }

    mark(): uint32 { return rowCount(this.history); }

    rewind(this: mut<Actions>, mark: uint32): void {
        while (rowCount(this.history) > mark) {
            const kind = popRow(this.history);
            if (kind.inRange(codeStaticRead, codeOperatorUpdate)) {
                if (this.staticRead.accepts(kind)) this.staticRead.takeLast();
                else if (this.comptimeTarget.accepts(kind)) this.comptimeTarget.takeLast();
                else if (this.comptime.accepts(kind)) this.comptime.takeLast();
                else if (this.constant.accepts(kind)) this.constant.takeLast();
                else if (this.constantRead.accepts(kind)) this.constantRead.takeLast();
                else if (this.jump.accepts(kind)) this.jump.takeLast();
                else if (this.qualifier.accepts(kind)) this.qualifier.takeLast();
                else if (this.slot.accepts(kind)) this.slot.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.inRange(codeCoalesce, codeResourceCall)) {
                if (this.coalesce.accepts(kind)) this.coalesce.takeLast();
                else if (this.conditional.accepts(kind)) this.conditional.takeLast();
                else if (this.test.accepts(kind)) this.test.takeLast();
                else if (this.patternTarget.accepts(kind)) this.patternTarget.takeLast();
                else if (this.suspension.accepts(kind)) this.suspension.takeLast();
                else if (this.resource.accepts(kind)) this.resource.takeLast();
                else if (this.resourceTarget.accepts(kind)) this.resourceTarget.takeLast();
                else if (this.resourceCall.accepts(kind)) this.resourceCall.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.inRange(codePayloadRead, codeExplicitCopy)) {
                if (this.payload.accepts(kind)) this.payload.takeLast();
                else if (this.array.accepts(kind)) this.array.takeLast();
                else if (this.collection.accepts(kind)) this.collection.takeLast();
                else if (this.finFrom.accepts(kind)) this.finFrom.takeLast();
                else if (this.branch.accepts(kind)) this.branch.takeLast();
                else if (this.protection.accepts(kind)) this.protection.takeLast();
                else if (this.copyTarget.accepts(kind)) this.copyTarget.takeLast();
                else if (this.explicitCopy.accepts(kind)) this.explicitCopy.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.inRange(codeMoveTarget, codeIndexPlace)) {
                if (this.moveTarget.accepts(kind)) this.moveTarget.takeLast();
                else if (this.explicitMove.accepts(kind)) this.explicitMove.takeLast();
                else if (this.local.accepts(kind)) this.local.takeLast();
                else if (this.methodCall.accepts(kind)) this.methodCall.takeLast();
                else if (this.method.accepts(kind)) this.method.takeLast();
                else if (this.construction.accepts(kind)) this.construction.takeLast();
                else if (this.fieldWrite.accepts(kind)) this.fieldWrite.takeLast();
                else if (this.index.accepts(kind)) this.index.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.inRange(codeFieldRead, codeExternalCall)) {
                if (this.field.accepts(kind)) this.field.takeLast();
                else if (this.arithmetic.accepts(kind)) this.arithmetic.takeLast();
                else if (this.overflow.accepts(kind)) this.overflow.takeLast();
                else if (this.number.accepts(kind)) this.number.takeLast();
                else if (this.parameter.accepts(kind)) this.parameter.takeLast();
                else if (this.named.accepts(kind)) this.named.takeLast();
                else if (this.sourceCall.accepts(kind)) this.sourceCall.takeLast();
                else if (this.externalCall.accepts(kind)) this.externalCall.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.inRange(codeUnsafe, codeMoveClosure)) {
                if (this.unsafe.accepts(kind)) this.unsafe.takeLast();
                else if (this.valueCall.accepts(kind)) this.valueCall.takeLast();
                else if (this.conversionTarget.accepts(kind)) this.conversionTarget.takeLast();
                else if (this.conversion.accepts(kind)) this.conversion.takeLast();
                else if (this.arrow.accepts(kind)) this.arrow.takeLast();
                else if (this.closure.accepts(kind)) this.closure.takeLast();
                else if (this.moveClosure.accepts(kind)) this.moveClosure.takeLast();
                else throw new Error("Missing operation column");
            } else throw new Error("Unrecorded operation");
        }
    }

    addStaticRead(this: mut<Actions>, type: TypeId, variable: TypeId): Action {
        return record(this.staticRead.prepare(actStaticRead), this.history, actStaticRead, type, new StaticRead(variable));
    }

    addComptimeTarget(this: mut<Actions>, value: owned<ComptimeTarget>): Action {
        const type = value.type;
        return record(this.comptimeTarget.prepare(actComptimeTarget), this.history, actComptimeTarget, type, move(value));
    }

    addComptime(this: mut<Actions>, target: ComptimeTarget): Action {
        return record(this.comptime.prepare(actComptime), this.history, actComptime, target.type, new Comptime(target));
    }

    addModuleConstant(this: mut<Actions>, type: TypeId, value: ConstantValue): Action {
        return record(this.constant.prepare(actModuleConstant), this.history, actModuleConstant, type, new ModuleConstant(value));
    }

    addConstantRead(this: mut<Actions>, type: TypeId, declaration: DeclarationId, definition: NodeId, owned: boolean): Action {
        return record(this.constantRead.prepare(actConstantRead), this.history, actConstantRead, type,
            new ConstantRead(declaration, definition, owned));
    }

    addJump(this: mut<Actions>, reason: ExitReason, type: TypeId, target: NodeId): Action {
        const kind = jumpKind(reason);
        return record(this.jump.prepare(kind), this.history, kind, type, new Jump(target));
    }

    addClassQualifier(this: mut<Actions>, type: TypeId, declaration: DeclarationId): Action {
        return record(this.qualifier.prepare(actClassQualifier), this.history, actClassQualifier, type, new ClassQualifier(declaration));
    }

    addSlotCall(this: mut<Actions>, kind: ActionKind, type: TypeId, slot: SlotOperator,
        declaration: DeclarationId, signature: TypeId, actuals: Environment | null): Action {
        return record(this.slot.prepare(kind), this.history, kind, type, new SlotCall(slot, declaration, signature, actuals));
    }

    addCoalesce(this: mut<Actions>, result: TypeId, present: TypeId, outcome: BranchOutcome): Action {
        return record(this.coalesce.prepare(actCoalesce), this.history, actCoalesce, result, new Coalesce(present, outcome));
    }

    addConditional(this: mut<Actions>, kind: ActionKind, type: TypeId, outcome: BranchOutcome): Action {
        return record(this.conditional.prepare(kind), this.history, kind, type, new Conditional(outcome));
    }

    addTypeTest(this: mut<Actions>, type: TypeId, target: PatternTarget, partition: Partition): Action {
        return record(this.test.prepare(actTypeTest), this.history, actTypeTest, type, new TypeTest(target, partition));
    }

    addPatternTarget(this: mut<Actions>, value: owned<PatternTarget>): Action {
        const type = value.type;
        return record(this.patternTarget.prepare(actPatternTarget), this.history, actPatternTarget, type, move(value));
    }

    addSuspension(this: mut<Actions>, kind: ActionKind, type: TypeId): Action {
        return record(this.suspension.prepare(kind), this.history, kind, type, new Suspension());
    }

    addResourceBuild(this: mut<Actions>, type: TypeId, resource: CoreDeclaration, signature: TypeId): Action {
        return record(this.resource.prepare(actResourceBuild), this.history, actResourceBuild, type, new ResourceBuild(resource, signature));
    }

    addResourceTarget(this: mut<Actions>, value: owned<ResourceTarget>): Action {
        const type = value.type;
        return record(this.resourceTarget.prepare(actResourceTarget), this.history, actResourceTarget, type, move(value));
    }

    addResourceCall(this: mut<Actions>, type: TypeId, target: ResourceTarget): Action {
        return record(this.resourceCall.prepare(actResourceCall), this.history, actResourceCall, type, new ResourceCall(target));
    }

    addPayloadSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, storage: TypeId,
        place: Place | null, guard: NodeId | null): Action {
        return record(this.payload.prepare(kind), this.history, kind, type, new PayloadSelection(storage, place, guard));
    }

    addArrayBuild(this: mut<Actions>, type: TypeId, collection: CoreDeclaration, requiredExtent: uint32 | null): Action {
        const kind = requiredExtent === null || requiredExtent === 0 ? actFixedArrayZero : actFixedArrayElements;
        return record(this.array.prepare(kind), this.history, kind, type, new ArrayBuild(collection, requiredExtent));
    }

    addCollectionHead(this: mut<Actions>, value: owned<CollectionHead>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.collection.prepare(kind), this.history, kind, type, move(value));
    }

    addFinFrom(this: mut<Actions>, value: owned<FinFrom>): Action {
        const type = value.type;
        return record(this.finFrom.prepare(actFinFrom), this.history, actFinFrom, type, move(value));
    }

    addBranch(this: mut<Actions>, type: TypeId, value: owned<Branch>): Action {
        return record(this.branch.prepare(actBranch), this.history, actBranch, type, move(value));
    }

    addProtection(this: mut<Actions>, type: TypeId, catches: boolean, finalizes: boolean, resumes: boolean, continues: boolean): Action {
        return record(this.protection.prepare(actTry), this.history, actTry, type, new Protection(catches, finalizes, resumes, continues));
    }

    addCopyTarget(this: mut<Actions>, value: owned<CopyTarget>): Action {
        const type = value.type;
        return record(this.copyTarget.prepare(actCopyTarget), this.history, actCopyTarget, type, move(value));
    }

    addExplicitCopy(this: mut<Actions>, type: TypeId, target: CopyTarget): Action {
        return record(this.explicitCopy.prepare(actExplicitCopy), this.history, actExplicitCopy, type, new ExplicitCopy(target));
    }

    addMoveTarget(this: mut<Actions>, value: owned<MoveTarget>): Action {
        const type = value.type;
        return record(this.moveTarget.prepare(actMoveTarget), this.history, actMoveTarget, type, move(value));
    }

    addExplicitMove(this: mut<Actions>, target: MoveTarget, live: boolean): Action {
        return record(this.explicitMove.prepare(actExplicitMove), this.history, actExplicitMove, target.type, new ExplicitMove(target, live));
    }

    addLocalAction(this: mut<Actions>, kind: ActionKind, type: TypeId, local: NodeId, storage: TypeId, access: ResultMode): Action {
        return record(this.local.prepare(kind), this.history, kind, type, new LocalAction(local, storage, access));
    }

    addMethodCall(this: mut<Actions>, type: TypeId, target: MethodSelection): Action {
        return record(this.methodCall.prepare(actMethodCall), this.history, actMethodCall, type, new MethodCall(target));
    }

    addMethodSelection(this: mut<Actions>, value: owned<MethodSelection>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.method.prepare(kind), this.history, kind, type, move(value));
    }

    addConstruction(this: mut<Actions>, type: TypeId, initializer: Initializer | null): Action {
        return record(this.construction.prepare(actConstruct), this.history, actConstruct, type, new Construction(initializer));
    }

    addFieldAction(this: mut<Actions>, kind: ActionKind, type: TypeId, field: DeclarationId): Action {
        return record(this.fieldWrite.prepare(kind), this.history, kind, type, new FieldAction(field));
    }

    addIndexSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, storage: TypeId, place: Place | null,
        index: uint32 | null, bounded: boolean): Action {
        return record(this.index.prepare(kind), this.history, kind, type, new IndexSelection(storage, place, index, bounded));
    }

    addFieldSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, field: DeclarationId, storage: TypeId, place: Place | null,
        installation: ResultMode): Action {
        return record(this.field.prepare(kind), this.history, kind, type, new FieldSelection(field, storage, place, installation));
    }

    addArithmetic(this: mut<Actions>, kind: ActionKind, operator: NumericOperator, domain: NumericDomain, type: TypeId, checked: boolean): Action {
        return record(this.arithmetic.prepare(kind), this.history, kind, type, new Arithmetic(operator, domain, checked));
    }

    addOverflowAction(this: mut<Actions>, kind: ActionKind, scope: CoreDeclaration, type: TypeId): Action {
        return record(this.overflow.prepare(kind), this.history, kind, type, new OverflowAction(scope));
    }

    addNumericAction(this: mut<Actions>, type: TypeId, bits: NumericBits): Action {
        return record(this.number.prepare(actNumeric), this.history, actNumeric, type, new NumericAction(bits));
    }

    addParameterAccess(this: mut<Actions>, kind: ActionKind, type: TypeId, parameter: uint32, storage: TypeId): Action {
        return record(this.parameter.prepare(kind), this.history, kind, type, new ParameterAccess(parameter, storage));
    }

    addNamedFunction(this: mut<Actions>, value: owned<NamedFunction>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.named.prepare(kind), this.history, kind, type, move(value));
    }

    addSourceCall(this: mut<Actions>, result: TypeId, target: NamedFunction): Action {
        return record(this.sourceCall.prepare(actSourceCall), this.history, actSourceCall, result, new SourceCall(target));
    }

    addExternalCall(this: mut<Actions>, type: TypeId, target: NamedFunction, acknowledgement: NodeId | null): Action {
        return record(this.externalCall.prepare(actExternalCall), this.history, actExternalCall, type, new ExternalCall(target, acknowledgement));
    }

    addUnsafeAction(this: mut<Actions>, kind: ActionKind, type: TypeId, operation: CoreDeclaration): Action {
        return record(this.unsafe.prepare(kind), this.history, kind, type, new UnsafeAction(operation));
    }

    addValueCall(this: mut<Actions>, value: owned<ValueCall>): Action {
        const type = value.type;
        return record(this.valueCall.prepare(actValueCall), this.history, actValueCall, type, move(value));
    }

    addConversionTarget(this: mut<Actions>, value: owned<ConversionTarget>): Action {
        const type = value.type;
        return record(this.conversionTarget.prepare(actConversionTarget), this.history, actConversionTarget, type, move(value));
    }

    addConversion(this: mut<Actions>, result: TypeId, target: ConversionTarget, checked: boolean): Action {
        return record(this.conversion.prepare(actConvert), this.history, actConvert, result, new Conversion(target, checked));
    }

    addArrowInput(this: mut<Actions>, kind: ActionKind, type: TypeId, local: NodeId,
        parameter: uint32, access: PassingMode): Action {
        return record(this.arrow.prepare(kind), this.history, kind, type, new ArrowInput(local, parameter, access));
    }

    addClosure(this: mut<Actions>, type: TypeId, moving: boolean): Action {
        return record(this.closure.prepare(actClosure), this.history, actClosure, type, new Closure(moving));
    }

    addMoveClosure(this: mut<Actions>, target: MoveTarget): Action {
        return record(this.moveClosure.prepare(actMoveClosure), this.history, actMoveClosure, target.type, new MoveClosure(target));
    }

    functionTarget(action: owned<Action>): borrow<NamedFunction> {
        if (action.kind.same(actSourceCall)) return this.sourceCall.get(action).target;
        if (action.kind.same(actExternalCall)) return this.externalCall.get(action).target;
        return this.named.get(action);
    }

    targetType(action: Action): TypeId {
        if (action.kind.same(actMethodCall)) return this.methodCall.get(action).target.type;
        if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall)) return this.functionTarget(action).type;
        if (action.kind.same(actResourceCall)) return this.resourceCall.get(action).target.type;
        if (action.kind.same(actFinFrom)) return this.finFrom.get(action).target.type;
        if (action.kind.same(actTypeTest)) return this.test.get(action).target.type;
        if (action.kind.same(actExplicitCopy)) return this.explicitCopy.get(action).target.type;
        if (action.kind.same(actConvert)) return this.conversion.get(action).target.type;
        if (action.kind.same(actComptime)) return this.comptime.get(action).target.type;
        if (action.kind.same(actExplicitMove)) return this.explicitMove.get(action).target.type;
        if (action.kind.same(actMoveClosure)) return this.moveClosure.get(action).target.type;
        throw new Error("Missing operation target");
    }

    coreOperation(action: Action): CoreId {
        if (this.unsafe.accepts(action.kind)) return this.unsafe.get(action).operation;
        if (action.kind.same(actCopyTarget)) return this.copyTarget.get(action).operation;
        if (action.kind.same(actMoveTarget)) return this.moveTarget.get(action).operation;
        if (action.kind.same(actPatternTarget)) return this.patternTarget.get(action).operation;
        if (action.kind.same(actComptimeTarget)) return this.comptimeTarget.get(action).operation;
        if (action.kind.same(actComptime)) return this.comptime.get(action).target.operation;
        if (action.kind.same(actTypeTest)) return this.test.get(action).target.operation;
        if (action.kind.same(actExplicitMove)) return this.explicitMove.get(action).target.operation;
        if (action.kind.same(actMoveClosure)) return this.moveClosure.get(action).target.operation;
        if (action.kind.same(actExplicitCopy)) return this.explicitCopy.get(action).target.operation;
        throw new Error("Missing core operation");
    }

    storageOf(action: Action): TypeId {
        if (this.local.accepts(action.kind)) return this.local.get(action).storage;
        if (this.parameter.accepts(action.kind)) return this.parameter.get(action).storage;
        if (this.field.accepts(action.kind)) return this.field.get(action).storage;
        if (this.index.accepts(action.kind)) return this.index.get(action).storage;
        if (this.payload.accepts(action.kind)) return this.payload.get(action).storage;
        throw new Error("Operation has no storage");
    }

    placeOf(action: Action): Place | null {
        if (this.field.accepts(action.kind)) return this.field.get(action).place;
        if (this.index.accepts(action.kind)) return this.index.get(action).place;
        if (this.payload.accepts(action.kind)) return this.payload.get(action).place;
        throw new Error("Operation has no place");
    }

    resultCopyOf(action: Action): boolean {
        if (this.sourceCall.accepts(action.kind)) return this.sourceCall.get(action).resultCopy;
        if (this.methodCall.accepts(action.kind)) return this.methodCall.get(action).resultCopy;
        if (this.externalCall.accepts(action.kind)) return this.externalCall.get(action).resultCopy;
        if (this.valueCall.accepts(action.kind)) return this.valueCall.get(action).resultCopy;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).resultCopy;
        throw new Error("Operation has no resultCopy");
    }

    parameterOf(action: Action): uint32 {
        if (this.parameter.accepts(action.kind)) return this.parameter.get(action).parameter;
        if (this.arrow.accepts(action.kind)) return this.arrow.get(action).parameter;
        throw new Error("Operation has no parameter");
    }

    outcomeOf(action: Action): BranchOutcome {
        if (this.conditional.accepts(action.kind)) return this.conditional.get(action).outcome;
        if (this.branch.accepts(action.kind)) return this.branch.get(action).outcome;
        if (this.coalesce.accepts(action.kind)) return this.coalesce.get(action).outcome;
        throw new Error("Operation has no outcome");
    }

    actualsOf(action: Action): Environment | null {
        if (this.named.accepts(action.kind)) return this.named.get(action).actuals;
        if (this.method.accepts(action.kind)) return this.method.get(action).actuals;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).actuals;
        throw new Error("Operation has no actuals");
    }

    signatureOf(action: Action): TypeId {
        if (this.slot.accepts(action.kind)) return this.slot.get(action).signature;
        if (this.valueCall.accepts(action.kind)) return this.valueCall.get(action).signature;
        if (this.resource.accepts(action.kind)) return this.resource.get(action).signature;
        throw new Error("Operation has no signature");
    }

    localOf(action: Action): NodeId {
        if (this.local.accepts(action.kind)) return this.local.get(action).local;
        if (this.arrow.accepts(action.kind)) return this.arrow.get(action).local;
        throw new Error("Operation has no local");
    }

    fieldOf(action: Action): DeclarationId {
        if (this.field.accepts(action.kind)) return this.field.get(action).field;
        if (this.fieldWrite.accepts(action.kind)) return this.fieldWrite.get(action).field;
        throw new Error("Operation has no field");
    }

    policyOf(action: Action): ArithmeticPolicy {
        if (this.arithmetic.accepts(action.kind)) return this.arithmetic.get(action).policy;
        if (this.conversion.accepts(action.kind)) return this.conversion.get(action).policy;
        throw new Error("Operation has no policy");
    }

    collectionOf(action: Action): CoreId {
        if (this.collection.accepts(action.kind)) return this.collection.get(action).collection;
        if (this.array.accepts(action.kind)) return this.array.get(action).collection;
        throw new Error("Operation has no collection");
    }

    operatorOf(action: Action): NumericOperator {
        if (this.arithmetic.accepts(action.kind)) return this.arithmetic.get(action).operator;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).operator;
        throw new Error("Operation has no operator");
    }
}
