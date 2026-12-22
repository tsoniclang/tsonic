import type { UseKind } from "../platform/vocabulary.js";
import { actAbsence, actAcknowledgement, actAndThen, actArithmetic, actArrayName, actArrayTarget, actArrowParameter,
    actArrowParameterName, actAwait, actBindLocal, actBranch, actBreak, actCatch, actCatchParameter, actCheckOverflow,
    actClassQualifier, actClosure, actCoalesce, actCompound, actComptime, actComptimeTarget, actConditional,
    actConditionalFieldWrite, actConditionalLocalWrite, actConditionalParameterWrite, actConstantRead, actConstruct,
    actConstructorName, actConstructorTarget, actContinue, actConversionTarget, actConvert, actCopyTarget,
    actDeclareLocal, actDiscard, actEqual, actExplicitCopy, actExplicitMove, actExternalCall, actExternalTarget,
    actExternalValue, actFalse, actFieldCopy, actFieldName, actFieldPlace, actFieldRead, actFinFactory,
    actFinFactoryName, actFinFrom, actFinQualifier, actFinally, actFixedArrayElements, actFixedArrayZero,
    actFunctionTarget, actFunctionValue, actGroup, actIndexCopy, actIndexPlace, actIndexRead, actInitializeField,
    actInitializeLocal, actInitializeParameter, actLiteralSign, actLocalCopy, actLocalName, actLocalPlace,
    actLocalRead, actMethodCall, actMethodName, actMethodTarget, actModuleConstant, actMoveClosure, actMoveTarget,
    actNot, actNotEqual, actNumeric, actOperationName, actOperatorCall, actOperatorUpdate, actOrElse,
    actOverflowTarget, actParameterCopy, actParameterPlace, actParameterRead, actPatternTarget, actPayloadCopy,
    actPayloadName, actPayloadPlace, actPayloadRead, actReceiver, actReceiverCopy, actReplaceField, actReplaceIndex,
    actReplaceLocal, actReplaceParameter, actReplacePayload, actResourceBuild, actResourceCall,
    actResourceConstructor, actResourceName, actResourceTarget, actReturn, actSourceCall, actStaticArgument,
    actStaticRead, actString, actThrow, actTrue, actTry, actTypeName, actTypeTest, actUnsafe, actUnsafeTarget,
    actValueCall, actYield } from "../check/action-kinds.js";
import { headerAnnotation, headerArityLiteral, headerBlock, headerClass, headerConstraintApplication,
    headerConstructor, headerConstructorBound, headerConstructorTemplate, headerDecorator, headerDecoratorName,
    headerDefiningName, headerExternalFunction, headerField, headerFunction, headerFunctionTemplate,
    headerImplements, headerInterface, headerMagnitude, headerMethod, headerMethodTemplate, headerOperatorBase,
    headerOperatorKey, headerOriginTerm, headerParameter, headerParameterName, headerPrivate, headerPublic,
    headerReadonly, headerReceiverName, headerReceiverParameter, headerRequirement, headerSignatureInput,
    headerSignatureName, headerStatic, headerStaticArgument, headerStaticBound, headerStaticMethod,
    headerStaticMethodTemplate, headerTypeAlias, headerTypeArguments, headerTypeHead, headerTypeName,
    headerTypeParameter, headerTypeParameterName, headerTypeParameters } from "../check/header-uses.js";
import type { Bodies } from "../check/body-data.js";
import type { ContextId, NodeId } from "../model/ids.js";
import { Error } from "../platform/core.js";

export function useKind(bodies: Bodies, site: NodeId, context: ContextId): UseKind | null {
    const role = bodies.headerAt(site, context);
    if (role === null) {
        const action = bodies.actionIn(site, context);
        if (action === null) return null;
        if (action.kind.between(actStaticRead, actCoalesce)) {
            if (action.kind.same(actStaticRead)) return "StaticRead";
            if (action.kind.same(actComptimeTarget)) return "ComptimeTarget";
            if (action.kind.same(actComptime)) return "Comptime";
            if (action.kind.same(actModuleConstant)) return "ModuleConstant";
            if (action.kind.same(actConstantRead)) return "ConstantRead";
            if (action.kind.same(actBreak)) return "Break";
            if (action.kind.same(actContinue)) return "Continue";
            if (action.kind.same(actClassQualifier)) return "ClassQualifier";
            if (action.kind.same(actOperatorCall)) return "OperatorCall";
            if (action.kind.same(actOperatorUpdate)) return "OperatorUpdate";
            if (action.kind.same(actCoalesce)) return "Coalesce";
        } else if (action.kind.between(actConditional, actPayloadRead)) {
            if (action.kind.same(actConditional)) return "Conditional";
            if (action.kind.same(actAndThen)) return "AndThen";
            if (action.kind.same(actOrElse)) return "OrElse";
            if (action.kind.same(actTypeTest)) return "TypeTest";
            if (action.kind.same(actPatternTarget)) return "PatternTarget";
            if (action.kind.same(actAwait)) return "Await";
            if (action.kind.same(actYield)) return "Yield";
            if (action.kind.same(actResourceBuild)) return "ResourceBuild";
            if (action.kind.same(actResourceTarget)) return "ResourceTarget";
            if (action.kind.same(actResourceCall)) return "ResourceCall";
            if (action.kind.same(actPayloadRead)) return "PayloadRead";
        } else if (action.kind.between(actPayloadPlace, actBranch)) {
            if (action.kind.same(actPayloadPlace)) return "PayloadPlace";
            if (action.kind.same(actPayloadCopy)) return "PayloadCopy";
            if (action.kind.same(actFixedArrayZero)) return "FixedArrayZero";
            if (action.kind.same(actFixedArrayElements)) return "FixedArrayElements";
            if (action.kind.same(actArrayName)) return "ArrayName";
            if (action.kind.same(actArrayTarget)) return "ArrayTarget";
            if (action.kind.same(actFinQualifier)) return "FinQualifier";
            if (action.kind.same(actFinFactoryName)) return "FinFactoryName";
            if (action.kind.same(actFinFactory)) return "FinFactory";
            if (action.kind.same(actFinFrom)) return "FinFrom";
            if (action.kind.same(actBranch)) return "Branch";
        } else if (action.kind.between(actTry, actLocalRead)) {
            if (action.kind.same(actTry)) return "Try";
            if (action.kind.same(actCopyTarget)) return "CopyTarget";
            if (action.kind.same(actExplicitCopy)) return "ExplicitCopy";
            if (action.kind.same(actMoveTarget)) return "MoveTarget";
            if (action.kind.same(actExplicitMove)) return "ExplicitMove";
            if (action.kind.same(actCatchParameter)) return "CatchParameter";
            if (action.kind.same(actConditionalLocalWrite)) return "ConditionalLocalWrite";
            if (action.kind.same(actLocalName)) return "LocalName";
            if (action.kind.same(actDeclareLocal)) return "DeclareLocal";
            if (action.kind.same(actBindLocal)) return "BindLocal";
            if (action.kind.same(actLocalRead)) return "LocalRead";
        } else if (action.kind.between(actLocalCopy, actInitializeField)) {
            if (action.kind.same(actLocalCopy)) return "LocalCopy";
            if (action.kind.same(actLocalPlace)) return "LocalPlace";
            if (action.kind.same(actInitializeLocal)) return "InitializeLocal";
            if (action.kind.same(actReplaceLocal)) return "ReplaceLocal";
            if (action.kind.same(actMethodCall)) return "MethodCall";
            if (action.kind.same(actMethodTarget)) return "MethodTarget";
            if (action.kind.same(actMethodName)) return "MethodName";
            if (action.kind.same(actConstruct)) return "Construct";
            if (action.kind.same(actConditionalFieldWrite)) return "ConditionalFieldWrite";
            if (action.kind.same(actFieldName)) return "FieldName";
            if (action.kind.same(actInitializeField)) return "InitializeField";
        } else if (action.kind.between(actReplaceField, actCheckOverflow)) {
            if (action.kind.same(actReplaceField)) return "ReplaceField";
            if (action.kind.same(actIndexRead)) return "IndexRead";
            if (action.kind.same(actIndexCopy)) return "IndexCopy";
            if (action.kind.same(actIndexPlace)) return "IndexPlace";
            if (action.kind.same(actFieldRead)) return "FieldRead";
            if (action.kind.same(actFieldCopy)) return "FieldCopy";
            if (action.kind.same(actFieldPlace)) return "FieldPlace";
            if (action.kind.same(actArithmetic)) return "Arithmetic";
            if (action.kind.same(actCompound)) return "Compound";
            if (action.kind.same(actOverflowTarget)) return "OverflowTarget";
            if (action.kind.same(actCheckOverflow)) return "CheckOverflow";
        } else if (action.kind.between(actNumeric, actReplaceIndex)) {
            if (action.kind.same(actNumeric)) return "Numeric";
            if (action.kind.same(actThrow)) return "Throw";
            if (action.kind.same(actCatch)) return "Catch";
            if (action.kind.same(actFinally)) return "Finally";
            if (action.kind.same(actResourceName)) return "ResourceName";
            if (action.kind.same(actResourceConstructor)) return "ResourceConstructor";
            if (action.kind.same(actOperationName)) return "OperationName";
            if (action.kind.same(actPayloadName)) return "PayloadName";
            if (action.kind.same(actReplacePayload)) return "ReplacePayload";
            if (action.kind.same(actAcknowledgement)) return "Acknowledgement";
            if (action.kind.same(actReplaceIndex)) return "ReplaceIndex";
        } else if (action.kind.between(actTypeName, actAbsence)) {
            if (action.kind.same(actTypeName)) return "TypeName";
            if (action.kind.same(actStaticArgument)) return "StaticArgument";
            if (action.kind.same(actReceiverCopy)) return "ReceiverCopy";
            if (action.kind.same(actReceiver)) return "Receiver";
            if (action.kind.same(actConstructorTarget)) return "ConstructorTarget";
            if (action.kind.same(actConstructorName)) return "ConstructorName";
            if (action.kind.same(actLiteralSign)) return "LiteralSign";
            if (action.kind.same(actTrue)) return "True";
            if (action.kind.same(actFalse)) return "False";
            if (action.kind.same(actString)) return "String";
            if (action.kind.same(actAbsence)) return "Absence";
        } else if (action.kind.between(actGroup, actConditionalParameterWrite)) {
            if (action.kind.same(actGroup)) return "Group";
            if (action.kind.same(actNot)) return "Not";
            if (action.kind.same(actEqual)) return "Equal";
            if (action.kind.same(actNotEqual)) return "NotEqual";
            if (action.kind.same(actReturn)) return "Return";
            if (action.kind.same(actDiscard)) return "Discard";
            if (action.kind.same(actParameterRead)) return "ParameterRead";
            if (action.kind.same(actParameterCopy)) return "ParameterCopy";
            if (action.kind.same(actParameterPlace)) return "ParameterPlace";
            if (action.kind.same(actInitializeParameter)) return "InitializeParameter";
            if (action.kind.same(actConditionalParameterWrite)) return "ConditionalParameterWrite";
        } else if (action.kind.between(actReplaceParameter, actConversionTarget)) {
            if (action.kind.same(actReplaceParameter)) return "ReplaceParameter";
            if (action.kind.same(actExternalValue)) return "ExternalValue";
            if (action.kind.same(actExternalTarget)) return "ExternalTarget";
            if (action.kind.same(actFunctionValue)) return "FunctionValue";
            if (action.kind.same(actFunctionTarget)) return "FunctionTarget";
            if (action.kind.same(actSourceCall)) return "SourceCall";
            if (action.kind.same(actExternalCall)) return "ExternalCall";
            if (action.kind.same(actUnsafe)) return "Unsafe";
            if (action.kind.same(actUnsafeTarget)) return "UnsafeTarget";
            if (action.kind.same(actValueCall)) return "ValueCall";
            if (action.kind.same(actConversionTarget)) return "ConversionTarget";
        } else if (action.kind.between(actConvert, actMoveClosure)) {
            if (action.kind.same(actConvert)) return "Convert";
            if (action.kind.same(actArrowParameter)) return "ArrowParameter";
            if (action.kind.same(actArrowParameterName)) return "ArrowParameterName";
            if (action.kind.same(actClosure)) return "Closure";
            if (action.kind.same(actMoveClosure)) return "MoveClosure";
        }
        throw new Error("Invalid checked operation");
    }
    if (role.same(headerMethod)) return "Method";
    if (role.same(headerMethodTemplate)) return "MethodTemplate";
    if (role.same(headerStaticMethod)) return "StaticMethod";
    if (role.same(headerStaticMethodTemplate)) return "StaticMethodTemplate";
    if (role.same(headerConstructor)) return "Constructor";
    if (role.same(headerConstructorTemplate)) return "ConstructorTemplate";
    if (role.same(headerFunction)) return "Function";
    if (role.same(headerFunctionTemplate)) return "FunctionTemplate";
    if (role.same(headerExternalFunction)) return "ExternalFunction";
    if (role.same(headerInterface)) return "Interface";
    if (role.same(headerRequirement)) return "Requirement";
    if (role.same(headerField)) return "Field";
    if (role.same(headerClass)) return "Class";
    if (role.same(headerTypeAlias)) return "TypeAlias";
    if (role.same(headerStaticArgument)) return "StaticArgument";
    if (role.same(headerStaticBound)) return "StaticBound";
    if (role.same(headerMagnitude)) return "Magnitude";
    if (role.same(headerOperatorKey)) return "OperatorKey";
    if (role.same(headerOperatorBase)) return "OperatorBase";
    if (role.same(headerConstructorBound)) return "ConstructorBound";
    if (role.same(headerArityLiteral)) return "ArityLiteral";
    if (role.same(headerConstraintApplication)) return "ConstraintApplication";
    if (role.same(headerTypeArguments)) return "TypeArguments";
    if (role.same(headerImplements)) return "Implements";
    if (role.same(headerReceiverParameter)) return "ReceiverParameter";
    if (role.same(headerReceiverName)) return "ReceiverName";
    if (role.same(headerStatic)) return "Static";
    if (role.same(headerPrivate)) return "Private";
    if (role.same(headerPublic)) return "Public";
    if (role.same(headerReadonly)) return "Readonly";
    if (role.same(headerDecorator)) return "Decorator";
    if (role.same(headerDecoratorName)) return "DecoratorName";
    if (role.same(headerDefiningName)) return "DefiningName";
    if (role.same(headerParameter)) return "Parameter";
    if (role.same(headerParameterName)) return "ParameterName";
    if (role.same(headerAnnotation)) return "Annotation";
    if (role.same(headerBlock)) return "Block";
    if (role.same(headerOriginTerm)) return "OriginTerm";
    if (role.same(headerSignatureInput)) return "SignatureInput";
    if (role.same(headerSignatureName)) return "SignatureName";
    if (role.same(headerTypeName)) return "TypeName";
    if (role.same(headerTypeHead)) return "TypeHead";
    if (role.same(headerTypeParameters)) return "TypeParameters";
    if (role.same(headerTypeParameter)) return "TypeParameter";
    if (role.same(headerTypeParameterName)) return "TypeParameterName";
    throw new Error("Missing checked header name");
}
