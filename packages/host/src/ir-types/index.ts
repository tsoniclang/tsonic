import type { NativeArrayExtentOf, NativeCarrierHoldingOf, IsNativeBinaryFloatPrimitive, IsNativeIntegerPrimitive, IsNativeSignedIntegerPrimitive, FloatingBitsFit, ExactFloat64LiteralFit, FloatingFormatWidth, NativeCarrierOf, OptionalValueDomainOf, LiteralCompatibilityOf, NativeIntegerGeometryOf, PlatformDeclarationKey, VerifyNativeFacts, MemberStorageData, CreateTypeInterner, InternType, ReadType, ReadSignature, ViewTypes,
  Substitute, SubstituteSignature, EncodeSelectorPath, CompareIndexSignatures, CompareMemberKeys, InstanceKey, SameInstance, ExecutionKey,
  DeclaredExecutionKey, BindingVectorKey, ReadBindingVectorKey, ArtifactBindingsKey, BindingVectorData, ArtifactBindingsData,
  SignatureRequestData, SignatureRequestKey, MemberTypeRequestData, TypeProductionRequestData, ConstantReferenceKey, ProjectBindingValues, HasLexicalTypeDependency, ReadLexicalTypeSupport, RigidBindings,
  AdmitTypePublicationStep, CreateTypePublicationWork, InternTypeGraph, RefuseTypeConstruction, TypePublicationRefusalOf } from "./contract.js";
import type { VisitDeclaredInstances } from "./contract.js";
import { createTypeInterner as create, internType as intern, visitDeclaredInstances as visitInstances,
  readType as read, readSignature as readCallable, viewTypes as view } from "./interner.js";
import { substitute as transform, substituteSignature as transformSignature, projectBindingValues as projectBindings,
  hasLexicalTypeDependency as dependsOnLexicalType, readLexicalTypeSupport as readLexicalSupport } from "./substitute.js";
import { internTypeGraph as graph } from "./intern-graph.js";
import type { JoinSourceChoice } from "./contract.js";
import type { NativeFloatingArithmeticOf, NativeFloatingGeometryOf, NativeFloatingOperandsOf, NativeIntegerFloatingFitOf, NativeIntegerFloatingFlowOf, NativeIntegerFlowOf, NativeMixedIntegerComparisonOf } from "./contract.js";
import type { NativeNumericPeerOf, NativeSumAbiFlow, VisitNativeSum, NativeStringUnionBaseOf, NativeSumCarrierOf, NativeSumPayloadOf } from "./contract.js";
import { nativeNumericPeerOf as numericPeer, nativeSumAbiFlow as sumAbi, nativeAbsenceComparisonOf as absenceComparison, visitNativeSum as visitSum, nativeSumCarrierOf as sumCarrier, nativeSumPayloadOf as sumPayload } from "./native-sum.js";
import { nativeFloatingArithmeticOf as floatingArithmetic, nativeFloatingGeometryOf as floatGeometry, nativeFloatingOperandsOf as floatingOperands, nativeMixedIntegerComparisonOf as mixedIntegerComparison,
  nativeIntegerFloatingFitOf as integerFloatingFit, nativeIntegerFloatingFlowOf as integerFloatingFlow, nativeIntegerFlowOf as integerFlow } from "./native-facts.js";
import { joinSourceChoice as joinChoice } from "./source-choice.js";
import { admitTypePublicationStep as publicationStep, createTypePublicationWork as publicationWork, publicationRefusalOf as publicationRefusal,
  refuseTypeConstruction as constructionRefusal } from "./work.js";
import { prepareClassBindings as prepareClass, projectBindingScope as projectScope, verifyBindings as verifyBindingVectors } from "./verify-bindings.js";
import type { IsNominalInstance, LiteralTypeValuesEqual, PrepareClassBindings, ProjectBindingScope, SameNominalInstanceOwner, VerifyBindings, VisitNominalInstanceDeclarations } from "./contract.js";
import { isNominalInstance as nominalInstance, sameNominalInstanceOwner as compareNominalOwner, visitNominalInstanceDeclarations as visitNominalDeclarations } from "./value.js";
import { nativeArrayExtentOf as arrayExtent, nativeCarrierHoldingOf as carrierHolding, isNativeBinaryFloatPrimitive as binaryFloatPrimitive, isNativeIntegerPrimitive as integerPrimitive, isNativeSignedIntegerPrimitive as signedIntegerPrimitive, nativeIntegerGeometryOf as integerGeometry, floatingBitsFit as floatingFit, floatingFormatWidth as floatingWidth, platformDeclarationKey as platformKey, verifyNativeFacts as verifyNative } from "./native-facts.js";
import type { NativeAbsenceComparisonOf, NativeCoalescingResultOf, NativeStringConcatenationOf, NativeOptionalIntegerLiteralFitOf, NativeCallableAbiFlow, NativeSignatureAbiFlow, VerifyDirectNativeSignature } from "./contract.js";
import type { FixedFormalCount } from "./contract.js";
import { literalTypeValuesEqual as equalLiterals, nativeCarrierOf as carrier,
  nativeCoalescingResultOf as coalescingResult, nativeStringConcatenationOf as stringConcatenation, optionalValueDomainOf as optionalValueDomain,
  nativeCallableAbiFlow as callableAbi, nativeSignatureAbiFlow as signatureAbi, nativeStringUnionBaseOf as stringUnionBase,
  verifyDirectNativeSignature as verifyNativeSignature } from "./native-carrier.js";
import { exactFloat64LiteralFit as exactFloat64, literalCompatibilityOf as literalCompatibility,
  nativeOptionalIntegerLiteralFitOf as optionalIntegerLiteralFit } from "./literal-compatibility.js";
import { selectorPathKey, typeProductionRequestData as projectTypeProductionRequest } from "./selector-path.js";
import { admitMemberKeyEncoding as admitKeyEncoding, compareAdmittedMemberKeys as compareAdmittedMembers, compareMemberKeys as compareMembers, findMemberByKey as findMember, sameAdmittedMemberOrigin as sameMemberOrigin } from "./canonical.js";
import type { AdmitMemberKeyEncoding, CompareAdmittedMemberKeys, FindMemberByKey, SameAdmittedMemberOrigin } from "./contract.js";
import { compareIndexSignatures as compareIndexes, artifactBindingsData as projectArtifactBindings, artifactBindingsKeyOf, bindingVectorData as projectBindingVector,
  bindingVectorKeyOf, readBindingVectorKey as readBindingKey, declaredExecutionKeyOf, executionKeyOf, instanceKeyOf, sameInstanceAs,
  signatureRequestData as projectSignatureRequest, signatureRequestKeyOf, memberTypeRequestData as projectMemberTypeRequest,
  constantReferenceKeyOf, rigidBindings as rigid, memberStorageData as projectMemberStorage } from "./value.js";

export const createTypeInterner: CreateTypeInterner = create;
export const visitDeclaredInstances: VisitDeclaredInstances = visitInstances;
export const createTypePublicationWork: CreateTypePublicationWork = publicationWork;
export const admitTypePublicationStep: AdmitTypePublicationStep = publicationStep;
export const refuseTypeConstruction: RefuseTypeConstruction = constructionRefusal;
export const typePublicationRefusalOf: TypePublicationRefusalOf = publicationRefusal;
export const internTypeGraph: InternTypeGraph = graph;
export const joinSourceChoice: JoinSourceChoice = joinChoice;
export const nativeCarrierHoldingOf: NativeCarrierHoldingOf = carrierHolding;
export const nativeArrayExtentOf: NativeArrayExtentOf = arrayExtent;
export const isNativeBinaryFloatPrimitive: IsNativeBinaryFloatPrimitive = binaryFloatPrimitive;
export const isNativeIntegerPrimitive: IsNativeIntegerPrimitive = integerPrimitive;
export const isNativeSignedIntegerPrimitive: IsNativeSignedIntegerPrimitive = signedIntegerPrimitive;
export const floatingBitsFit: FloatingBitsFit = floatingFit;
export const floatingFormatWidth: FloatingFormatWidth = floatingWidth;
export const nativeFloatingGeometryOf: NativeFloatingGeometryOf = floatGeometry;
export const nativeFloatingOperandsOf: NativeFloatingOperandsOf = floatingOperands;
export const nativeMixedIntegerComparisonOf: NativeMixedIntegerComparisonOf = mixedIntegerComparison;
export const nativeIntegerFloatingFitOf: NativeIntegerFloatingFitOf = integerFloatingFit;
export const nativeIntegerFloatingFlowOf: NativeIntegerFloatingFlowOf = integerFloatingFlow;
export const nativeIntegerFlowOf: NativeIntegerFlowOf = integerFlow;
export const nativeCarrierOf: NativeCarrierOf = carrier;
export const nativeStringConcatenationOf: NativeStringConcatenationOf = stringConcatenation;
export const optionalValueDomainOf: OptionalValueDomainOf = optionalValueDomain;
export const nativeCoalescingResultOf: NativeCoalescingResultOf = coalescingResult;
export const nativeAbsenceComparisonOf: NativeAbsenceComparisonOf = absenceComparison;
export const literalCompatibilityOf: LiteralCompatibilityOf = literalCompatibility;
export const nativeOptionalIntegerLiteralFitOf: NativeOptionalIntegerLiteralFitOf = optionalIntegerLiteralFit;
export const nativeSumPayloadOf: NativeSumPayloadOf = sumPayload;
export const visitNativeSum: VisitNativeSum = visitSum;
export const nativeNumericPeerOf: NativeNumericPeerOf = numericPeer;
export const nativeSumAbiFlow: NativeSumAbiFlow = sumAbi;
export const nativeSumCarrierOf: NativeSumCarrierOf = sumCarrier;
export const nativeStringUnionBaseOf: NativeStringUnionBaseOf = stringUnionBase;
export const exactFloat64LiteralFit: ExactFloat64LiteralFit = exactFloat64;
export const nativeIntegerGeometryOf: NativeIntegerGeometryOf = integerGeometry;
export const nativeFloatingArithmeticOf: NativeFloatingArithmeticOf = floatingArithmetic;
export const platformDeclarationKey: PlatformDeclarationKey = platformKey;
export const verifyNativeFacts: VerifyNativeFacts = verifyNative;
export const memberStorageData: MemberStorageData = projectMemberStorage;
export const internType: InternType = intern;
export const readType: ReadType = read;
export const readSignature: ReadSignature = readCallable;
export const viewTypes: ViewTypes = view;
export const constantReferenceKey: ConstantReferenceKey = constantReferenceKeyOf;
export const substitute: Substitute = transform;
export const substituteSignature: SubstituteSignature = transformSignature;
export const projectBindingValues: ProjectBindingValues = projectBindings;
export const hasLexicalTypeDependency: HasLexicalTypeDependency = dependsOnLexicalType;
export const readLexicalTypeSupport: ReadLexicalTypeSupport = readLexicalSupport;
export const verifyDirectNativeSignature: VerifyDirectNativeSignature = verifyNativeSignature;
export const nativeCallableAbiFlow: NativeCallableAbiFlow = callableAbi;
export const nativeSignatureAbiFlow: NativeSignatureAbiFlow = signatureAbi;
export const fixedFormalCount: FixedFormalCount = ({ parameters }) =>
  parameters.length - (parameters.at(-1)?.kind === "rest" ? 1 : 0);
export const compareIndexSignatures: CompareIndexSignatures = compareIndexes;
export const compareMemberKeys: CompareMemberKeys = compareMembers;
export const admitMemberKeyEncoding: AdmitMemberKeyEncoding = admitKeyEncoding;
export const compareAdmittedMemberKeys: CompareAdmittedMemberKeys = compareAdmittedMembers;
export const sameAdmittedMemberOrigin: SameAdmittedMemberOrigin = sameMemberOrigin;
export const findMemberByKey: FindMemberByKey = findMember;
export const verifyBindings: VerifyBindings = verifyBindingVectors;
export const projectBindingScope: ProjectBindingScope = projectScope;
export const prepareClassBindings: PrepareClassBindings = prepareClass;
export const sameNominalInstanceOwner: SameNominalInstanceOwner = compareNominalOwner;
export const isNominalInstance: IsNominalInstance = nominalInstance;
export const visitNominalInstanceDeclarations: VisitNominalInstanceDeclarations = visitNominalDeclarations;
export const literalTypeValuesEqual: LiteralTypeValuesEqual = equalLiterals;
export const encodeSelectorPath: EncodeSelectorPath = selectorPathKey;
export const typeProductionRequestData: TypeProductionRequestData = projectTypeProductionRequest;
export const instanceKey: InstanceKey = instanceKeyOf;
export const sameInstance: SameInstance = sameInstanceAs;
export const executionKey: ExecutionKey = executionKeyOf;
export const declaredExecutionKey: DeclaredExecutionKey = declaredExecutionKeyOf;
export const bindingVectorKey: BindingVectorKey = bindingVectorKeyOf;
export const readBindingVectorKey: ReadBindingVectorKey = readBindingKey;
export const artifactBindingsKey: ArtifactBindingsKey = artifactBindingsKeyOf;
export const bindingVectorData: BindingVectorData = projectBindingVector;
export const artifactBindingsData: ArtifactBindingsData = projectArtifactBindings;
export const signatureRequestData: SignatureRequestData = projectSignatureRequest;
export const signatureRequestKey: SignatureRequestKey = signatureRequestKeyOf;
export const memberTypeRequestData: MemberTypeRequestData = projectMemberTypeRequest;
export const rigidBindings: RigidBindings = rigid;
