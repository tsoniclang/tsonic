import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  TypedCallable, TypedIndexDeclaration, TypedPhase, TypedPredicate, TypedStorageDeclaration, TypedType, TypedTypeParameter, TypedValue
} from "./contract.js";
import type {
  Origin
} from "../ids/contract.js";
import type {
  ArrayTypeNode, CallSignatureDeclaration, ConditionalTypeNode, ConstructSignatureDeclaration, ConstructorTypeNode, ExpressionWithTypeArguments, FunctionTypeNode, ImportTypeNode, IndexSignatureDeclaration, IndexedAccessTypeNode, InferTypeNode, IntersectionTypeNode, KeywordTypeNode, LiteralTypeNode, MappedTypeNode, MethodSignatureDeclaration, ModifierList, NamedTupleMember, NodeList, OptionalTypeNode, ParameterDeclaration, ParenthesizedTypeNode, PropertySignatureDeclaration, RestTypeNode, TemplateLiteralTypeNode, TemplateLiteralTypeSpan, TextRange, ThisTypeNode, TupleTypeNode, TypeAssertion, TypeElement, TypeLiteralNode, TypeNode, TypeOperatorNode, TypeParameterDeclaration, TypePredicateNode, TypeQueryNode, TypeReferenceNode, UnionTypeNode
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, syntaxReference, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface SyntaxTypesVisitReads {
  readonly work_L_ParameterDeclaration_: TirRecordVisitPlan<NodeList<ParameterDeclaration<TypedPhase>>>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_TypedCallable: TirRecordVisitPlan<TypedCallable>;
  readonly work_TypedIndexDeclaration: TirRecordVisitPlan<TypedIndexDeclaration>;
  readonly work_TypedPredicate: TirRecordVisitPlan<TypedPredicate>;
  readonly work_TypedStorageDeclaration: TirRecordVisitPlan<TypedStorageDeclaration>;
  readonly work_TypedType: TirRecordVisitPlan<TypedType>;
  readonly work_TypedTypeParameter: TirRecordVisitPlan<TypedTypeParameter>;
  readonly work_TypedValue: TirRecordVisitPlan<TypedValue>;
}

export interface SyntaxTypesVisitModel {
  readonly work_CallSignatureDeclaration: (value: CallSignatureDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ConstructSignatureDeclaration: (value: ConstructSignatureDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_IndexSignatureDeclaration: (value: IndexSignatureDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_MethodSignatureDeclaration: (value: MethodSignatureDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_PropertySignatureDeclaration: (value: PropertySignatureDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeAssertion: (value: TypeAssertion<TypedPhase>) => TirTypedRecordWork;
  readonly work_KeywordTypeNode: (value: KeywordTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_UnionTypeNode: (value: UnionTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_IntersectionTypeNode: (value: IntersectionTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ConditionalTypeNode: (value: ConditionalTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeOperatorNode: (value: TypeOperatorNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_InferTypeNode: (value: InferTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ArrayTypeNode: (value: ArrayTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_IndexedAccessTypeNode: (value: IndexedAccessTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeReferenceNode: (value: TypeReferenceNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_LiteralTypeNode: (value: LiteralTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ThisTypeNode: (value: ThisTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypePredicateNode: (value: TypePredicateNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeQueryNode: (value: TypeQueryNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_MappedTypeNode: (value: MappedTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeLiteralNode: (value: TypeLiteralNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TupleTypeNode: (value: TupleTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamedTupleMember: (value: NamedTupleMember<TypedPhase>) => TirTypedRecordWork;
  readonly work_OptionalTypeNode: (value: OptionalTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_RestTypeNode: (value: RestTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ParenthesizedTypeNode: (value: ParenthesizedTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_FunctionTypeNode: (value: FunctionTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ConstructorTypeNode: (value: ConstructorTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateLiteralTypeNode: (value: TemplateLiteralTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportTypeNode: (value: ImportTypeNode<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeParameterDeclaration: (value: TypeParameterDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_L_TypeParameterDeclaration_: TirRecordVisitPlan<NodeList<TypeParameterDeclaration<TypedPhase>>>;
  readonly work_L_ExpressionWithTypeArguments_: TirRecordVisitPlan<NodeList<ExpressionWithTypeArguments<TypedPhase>>>;
  readonly work_L_TypeElement_: TirRecordVisitPlan<NodeList<TypeElement<TypedPhase>>>;
  readonly work_L_TypeNode_: TirRecordVisitPlan<NodeList<TypeNode<TypedPhase>>>;
  readonly work_L_TemplateLiteralTypeSpan_: TirRecordVisitPlan<NodeList<TemplateLiteralTypeSpan<TypedPhase>>>;
}

export const createSyntaxTypesVisits = (kernel: TirVisitKernel, read: SyntaxTypesVisitReads): SyntaxTypesVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const work_CallSignatureDeclaration: (value: CallSignatureDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<CallSignatureDeclaration<TypedPhase>>("CallSignatureDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_ConstructSignatureDeclaration: (value: ConstructSignatureDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ConstructSignatureDeclaration<TypedPhase>>("ConstructSignatureDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_IndexSignatureDeclaration: (value: IndexSignatureDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<IndexSignatureDeclaration<TypedPhase>>("IndexSignatureDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedIndexDeclaration.write(value.tsonic))
    .finish());
  const work_MethodSignatureDeclaration: (value: MethodSignatureDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<MethodSignatureDeclaration<TypedPhase>>("MethodSignatureDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedCallable.write(value.tsonic))
    .finish());
  const work_PropertySignatureDeclaration: (value: PropertySignatureDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PropertySignatureDeclaration<TypedPhase>>("PropertySignatureDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => read.work_TypedStorageDeclaration.write(value.tsonic))
    .finish());
  const work_TypeAssertion: (value: TypeAssertion<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeAssertion<TypedPhase>>("TypeAssertion", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedValue.write(value.tsonic))
    .finish());
  const work_KeywordTypeNode: (value: KeywordTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<KeywordTypeNode<TypedPhase>>("KeywordTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_UnionTypeNode: (value: UnionTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<UnionTypeNode<TypedPhase>>("UnionTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("types", value => work_L_TypeNode_.write(value.types))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_IntersectionTypeNode: (value: IntersectionTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<IntersectionTypeNode<TypedPhase>>("IntersectionTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("types", value => work_L_TypeNode_.write(value.types))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ConditionalTypeNode: (value: ConditionalTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ConditionalTypeNode<TypedPhase>>("ConditionalTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("checkType", value => syntaxReference("$TypeNode", value.checkType))
    .field("extendsType", value => syntaxReference("$TypeNode", value.extendsType))
    .field("trueType", value => syntaxReference("$TypeNode", value.trueType))
    .field("falseType", value => syntaxReference("$TypeNode", value.falseType))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TypeOperatorNode: (value: TypeOperatorNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeOperatorNode<TypedPhase>>("TypeOperatorNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("operator", value => scalarWork("TypeOperatorKind", value.operator))
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_InferTypeNode: (value: InferTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<InferTypeNode<TypedPhase>>("InferTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeParameter", value => syntaxReference("$TypeParameterDeclaration", value.typeParameter))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ArrayTypeNode: (value: ArrayTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ArrayTypeNode<TypedPhase>>("ArrayTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elementType", value => syntaxReference("$TypeNode", value.elementType))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_IndexedAccessTypeNode: (value: IndexedAccessTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<IndexedAccessTypeNode<TypedPhase>>("IndexedAccessTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("objectType", value => syntaxReference("$TypeNode", value.objectType))
    .field("indexType", value => syntaxReference("$TypeNode", value.indexType))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TypeReferenceNode: (value: TypeReferenceNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeReferenceNode<TypedPhase>>("TypeReferenceNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => work_L_TypeNode_.write(actual)))
    .field("typeName", value => syntaxReference("$EntityName", value.typeName))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_LiteralTypeNode: (value: LiteralTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<LiteralTypeNode<TypedPhase>>("LiteralTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("literal", value => syntaxReference("$LiteralTypeChild", value.literal))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ThisTypeNode: (value: ThisTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ThisTypeNode<TypedPhase>>("ThisTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TypePredicateNode: (value: TypePredicateNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypePredicateNode<TypedPhase>>("TypePredicateNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("assertsModifier", value => nullableWork(value.assertsModifier, actual => syntaxReference("$AssertsKeyword", actual)))
    .field("parameterName", value => syntaxReference("$TypePredicateParameterName", value.parameterName))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedPredicate.write(value.tsonic))
    .finish());
  const work_TypeQueryNode: (value: TypeQueryNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeQueryNode<TypedPhase>>("TypeQueryNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => work_L_TypeNode_.write(actual)))
    .field("exprName", value => syntaxReference("$EntityName", value.exprName))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_MappedTypeNode: (value: MappedTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<MappedTypeNode<TypedPhase>>("MappedTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("readonlyToken", value => nullableWork(value.readonlyToken, actual => syntaxReference("$MappedReadonlyToken", actual)))
    .field("typeParameter", value => syntaxReference("$TypeParameterDeclaration", value.typeParameter))
    .field("nameType", value => nullableWork(value.nameType, actual => syntaxReference("$TypeNode", actual)))
    .field("questionToken", value => nullableWork(value.questionToken, actual => syntaxReference("$MappedQuestionToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("members", value => nullableWork(value.members, actual => work_L_TypeElement_.write(actual)))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TypeLiteralNode: (value: TypeLiteralNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeLiteralNode<TypedPhase>>("TypeLiteralNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("members", value => work_L_TypeElement_.write(value.members))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TupleTypeNode: (value: TupleTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TupleTypeNode<TypedPhase>>("TupleTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elements", value => work_L_TypeNode_.write(value.elements))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_NamedTupleMember: (value: NamedTupleMember<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamedTupleMember<TypedPhase>>("NamedTupleMember", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("dotDotDotToken", value => nullableWork(value.dotDotDotToken, actual => syntaxReference("$DotDotDotToken", actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("questionToken", value => nullableWork(value.questionToken, actual => syntaxReference("$QuestionToken", actual)))
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_OptionalTypeNode: (value: OptionalTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<OptionalTypeNode<TypedPhase>>("OptionalTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_RestTypeNode: (value: RestTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<RestTypeNode<TypedPhase>>("RestTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ParenthesizedTypeNode: (value: ParenthesizedTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ParenthesizedTypeNode<TypedPhase>>("ParenthesizedTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_FunctionTypeNode: (value: FunctionTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<FunctionTypeNode<TypedPhase>>("FunctionTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ConstructorTypeNode: (value: ConstructorTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ConstructorTypeNode<TypedPhase>>("ConstructorTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TemplateLiteralTypeNode: (value: TemplateLiteralTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateLiteralTypeNode<TypedPhase>>("TemplateLiteralTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("head", value => syntaxReference("$TemplateHead", value.head))
    .field("templateSpans", value => work_L_TemplateLiteralTypeSpan_.write(value.templateSpans))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_ImportTypeNode: (value: ImportTypeNode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportTypeNode<TypedPhase>>("ImportTypeNode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => work_L_TypeNode_.write(actual)))
    .field("isTypeOf", value => scalarWork("boolean", value.isTypeOf))
    .field("argument", value => syntaxReference("$TypeNode", value.argument))
    .field("attributes", value => nullableWork(value.attributes, actual => syntaxReference("$ImportAttributes", actual)))
    .field("qualifier", value => nullableWork(value.qualifier, actual => syntaxReference("$EntityName", actual)))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_TypeParameterDeclaration: (value: TypeParameterDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeParameterDeclaration<TypedPhase>>("TypeParameterDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("constraint", value => nullableWork(value.constraint, actual => syntaxReference("$TypeNode", actual)))
    .field("expression", value => nullableWork(value.expression, actual => syntaxReference("$Expression", actual)))
    .field("defaultType", value => nullableWork(value.defaultType, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => read.work_TypedTypeParameter.write(value.tsonic))
    .finish());
  const work_L_TypeParameterDeclaration_: TirRecordVisitPlan<NodeList<TypeParameterDeclaration<TypedPhase>>> = defineRecord<NodeList<TypeParameterDeclaration<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TypeParameterDeclaration]", value.nodes, actual => syntaxReference("$TypeParameterDeclaration", actual)))
    .finish());
  const work_L_ExpressionWithTypeArguments_: TirRecordVisitPlan<NodeList<ExpressionWithTypeArguments<TypedPhase>>> = defineRecord<NodeList<ExpressionWithTypeArguments<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ExpressionWithTypeArguments]", value.nodes, actual => syntaxReference("$ExpressionWithTypeArguments", actual)))
    .finish());
  const work_L_TypeElement_: TirRecordVisitPlan<NodeList<TypeElement<TypedPhase>>> = defineRecord<NodeList<TypeElement<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TypeElement]", value.nodes, actual => syntaxReference("$TypeElement", actual)))
    .finish());
  const work_L_TypeNode_: TirRecordVisitPlan<NodeList<TypeNode<TypedPhase>>> = defineRecord<NodeList<TypeNode<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TypeNode]", value.nodes, actual => syntaxReference("$TypeNode", actual)))
    .finish());
  const work_L_TemplateLiteralTypeSpan_: TirRecordVisitPlan<NodeList<TemplateLiteralTypeSpan<TypedPhase>>> = defineRecord<NodeList<TemplateLiteralTypeSpan<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TemplateLiteralTypeSpan]", value.nodes, actual => syntaxReference("$TemplateLiteralTypeSpan", actual)))
    .finish());
  return { work_CallSignatureDeclaration, work_ConstructSignatureDeclaration, work_IndexSignatureDeclaration, work_MethodSignatureDeclaration, work_PropertySignatureDeclaration, work_TypeAssertion, work_KeywordTypeNode, work_UnionTypeNode, work_IntersectionTypeNode, work_ConditionalTypeNode, work_TypeOperatorNode, work_InferTypeNode, work_ArrayTypeNode, work_IndexedAccessTypeNode, work_TypeReferenceNode, work_LiteralTypeNode, work_ThisTypeNode, work_TypePredicateNode, work_TypeQueryNode, work_MappedTypeNode, work_TypeLiteralNode, work_TupleTypeNode, work_NamedTupleMember, work_OptionalTypeNode, work_RestTypeNode, work_ParenthesizedTypeNode, work_FunctionTypeNode, work_ConstructorTypeNode, work_TemplateLiteralTypeNode, work_ImportTypeNode, work_TypeParameterDeclaration, work_L_TypeParameterDeclaration_, work_L_ExpressionWithTypeArguments_, work_L_TypeElement_, work_L_TypeNode_, work_L_TemplateLiteralTypeSpan_ };
};
