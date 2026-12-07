import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  TypedPhase
} from "./contract.js";
import type {
  Origin
} from "../ids/contract.js";
import type {
  JSDoc, JSDocAllType, JSDocAugmentsTag, JSDocCallbackTag, JSDocComment, JSDocDeprecatedTag, JSDocImplementsTag, JSDocImportTag, JSDocLink, JSDocLinkCode, JSDocLinkPlain, JSDocNameReference, JSDocNonNullableType, JSDocNullableType, JSDocOptionalType, JSDocOverloadTag, JSDocOverrideTag, JSDocParameterOrPropertyTag, JSDocPrivateTag, JSDocProtectedTag, JSDocPublicTag, JSDocReadonlyTag, JSDocReturnTag, JSDocSatisfiesTag, JSDocSeeTag, JSDocSignature, JSDocTag, JSDocTemplateTag, JSDocText, JSDocThisTag, JSDocThrowsTag, JSDocTypeExpression, JSDocTypeLiteral, JSDocTypeTag, JSDocTypedefTag, JSDocUnknownTag, JSDocVariadicType, NodeList, ParameterDeclaration, TextRange, TypeParameterDeclaration
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, syntaxReference, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface SyntaxDocsVisitReads {
  readonly work_L_ParameterDeclaration_: TirRecordVisitPlan<NodeList<ParameterDeclaration<TypedPhase>>>;
  readonly work_L_TypeParameterDeclaration_: TirRecordVisitPlan<NodeList<TypeParameterDeclaration<TypedPhase>>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
}

export interface SyntaxDocsVisitModel {
  readonly work_JSDoc: (value: JSDoc<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocTypeExpression: (value: JSDocTypeExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocNonNullableType: (value: JSDocNonNullableType<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocNullableType: (value: JSDocNullableType<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocAllType: (value: JSDocAllType<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocVariadicType: (value: JSDocVariadicType<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocOptionalType: (value: JSDocOptionalType<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocTypeTag: (value: JSDocTypeTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocUnknownTag: (value: JSDocUnknownTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocTemplateTag: (value: JSDocTemplateTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocReturnTag: (value: JSDocReturnTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocPublicTag: (value: JSDocPublicTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocPrivateTag: (value: JSDocPrivateTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocProtectedTag: (value: JSDocProtectedTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocReadonlyTag: (value: JSDocReadonlyTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocOverrideTag: (value: JSDocOverrideTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocDeprecatedTag: (value: JSDocDeprecatedTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocSeeTag: (value: JSDocSeeTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocImplementsTag: (value: JSDocImplementsTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocAugmentsTag: (value: JSDocAugmentsTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocSatisfiesTag: (value: JSDocSatisfiesTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocThrowsTag: (value: JSDocThrowsTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocThisTag: (value: JSDocThisTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocImportTag: (value: JSDocImportTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocCallbackTag: (value: JSDocCallbackTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocOverloadTag: (value: JSDocOverloadTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocTypedefTag: (value: JSDocTypedefTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocSignature: (value: JSDocSignature<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocNameReference: (value: JSDocNameReference<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocText: (value: JSDocText<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocLink: (value: JSDocLink<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocLinkPlain: (value: JSDocLinkPlain<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocLinkCode: (value: JSDocLinkCode<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocTypeLiteral: (value: JSDocTypeLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_JSDocParameterOrPropertyTag: (value: JSDocParameterOrPropertyTag<TypedPhase>) => TirTypedRecordWork;
  readonly work_L_JSDocComment_: TirRecordVisitPlan<NodeList<JSDocComment<TypedPhase>>>;
  readonly work_L_JSDocTag_: TirRecordVisitPlan<NodeList<JSDocTag<TypedPhase>>>;
}

export const createSyntaxDocsVisits = (kernel: TirVisitKernel, read: SyntaxDocsVisitReads): SyntaxDocsVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const work_JSDoc: (value: JSDoc<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDoc<TypedPhase>>("JSDoc", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("comment", value => work_L_JSDocComment_.write(value.comment))
    .field("tags", value => nullableWork(value.tags, actual => work_L_JSDocTag_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocTypeExpression: (value: JSDocTypeExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocTypeExpression<TypedPhase>>("JSDocTypeExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocNonNullableType: (value: JSDocNonNullableType<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocNonNullableType<TypedPhase>>("JSDocNonNullableType", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocNullableType: (value: JSDocNullableType<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocNullableType<TypedPhase>>("JSDocNullableType", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocAllType: (value: JSDocAllType<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocAllType<TypedPhase>>("JSDocAllType", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocVariadicType: (value: JSDocVariadicType<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocVariadicType<TypedPhase>>("JSDocVariadicType", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocOptionalType: (value: JSDocOptionalType<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocOptionalType<TypedPhase>>("JSDocOptionalType", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocTypeTag: (value: JSDocTypeTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocTypeTag<TypedPhase>>("JSDocTypeTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => syntaxReference("$SyntaxNode", value.typeExpression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocUnknownTag: (value: JSDocUnknownTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocUnknownTag<TypedPhase>>("JSDocUnknownTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocTemplateTag: (value: JSDocTemplateTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocTemplateTag<TypedPhase>>("JSDocTemplateTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("constraint", value => syntaxReference("$SyntaxNode", value.constraint))
    .field("typeParameters", value => read.work_L_TypeParameterDeclaration_.write(value.typeParameters))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocReturnTag: (value: JSDocReturnTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocReturnTag<TypedPhase>>("JSDocReturnTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => nullableWork(value.typeExpression, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocPublicTag: (value: JSDocPublicTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocPublicTag<TypedPhase>>("JSDocPublicTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocPrivateTag: (value: JSDocPrivateTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocPrivateTag<TypedPhase>>("JSDocPrivateTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocProtectedTag: (value: JSDocProtectedTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocProtectedTag<TypedPhase>>("JSDocProtectedTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocReadonlyTag: (value: JSDocReadonlyTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocReadonlyTag<TypedPhase>>("JSDocReadonlyTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocOverrideTag: (value: JSDocOverrideTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocOverrideTag<TypedPhase>>("JSDocOverrideTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocDeprecatedTag: (value: JSDocDeprecatedTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocDeprecatedTag<TypedPhase>>("JSDocDeprecatedTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocSeeTag: (value: JSDocSeeTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocSeeTag<TypedPhase>>("JSDocSeeTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("nameExpression", value => syntaxReference("$TypeNode", value.nameExpression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocImplementsTag: (value: JSDocImplementsTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocImplementsTag<TypedPhase>>("JSDocImplementsTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("className", value => syntaxReference("$ExpressionWithTypeArguments", value.className))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocAugmentsTag: (value: JSDocAugmentsTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocAugmentsTag<TypedPhase>>("JSDocAugmentsTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("className", value => syntaxReference("$ExpressionWithTypeArguments", value.className))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocSatisfiesTag: (value: JSDocSatisfiesTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocSatisfiesTag<TypedPhase>>("JSDocSatisfiesTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => syntaxReference("$TypeNode", value.typeExpression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocThrowsTag: (value: JSDocThrowsTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocThrowsTag<TypedPhase>>("JSDocThrowsTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => nullableWork(value.typeExpression, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocThisTag: (value: JSDocThisTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocThisTag<TypedPhase>>("JSDocThisTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => syntaxReference("$TypeNode", value.typeExpression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocImportTag: (value: JSDocImportTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocImportTag<TypedPhase>>("JSDocImportTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("importClause", value => nullableWork(value.importClause, actual => syntaxReference("$ImportClause", actual)))
    .field("moduleSpecifier", value => syntaxReference("$Expression", value.moduleSpecifier))
    .field("attributes", value => nullableWork(value.attributes, actual => syntaxReference("$ImportAttributes", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocCallbackTag: (value: JSDocCallbackTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocCallbackTag<TypedPhase>>("JSDocCallbackTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => syntaxReference("$TypeNode", value.typeExpression))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$JSDocFullName", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocOverloadTag: (value: JSDocOverloadTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocOverloadTag<TypedPhase>>("JSDocOverloadTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => syntaxReference("$TypeNode", value.typeExpression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocTypedefTag: (value: JSDocTypedefTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocTypedefTag<TypedPhase>>("JSDocTypedefTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("typeExpression", value => nullableWork(value.typeExpression, actual => syntaxReference("$SyntaxNode", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$JSDocFullName", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocSignature: (value: JSDocSignature<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocSignature<TypedPhase>>("JSDocSignature", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("typeParameters", value => nullableWork(value.typeParameters, actual => read.work_L_TypeParameterDeclaration_.write(actual)))
    .field("parameters", value => read.work_L_ParameterDeclaration_.write(value.parameters))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("fullSignature", value => nullableWork(value.fullSignature, actual => syntaxReference("$TypeNode", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocNameReference: (value: JSDocNameReference<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocNameReference<TypedPhase>>("JSDocNameReference", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$EntityName", value.name))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocText: (value: JSDocText<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocText<TypedPhase>>("JSDocText", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => sequenceWork("[string]", value.text, actual => scalarWork("string", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocLink: (value: JSDocLink<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocLink<TypedPhase>>("JSDocLink", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => sequenceWork("[string]", value.text, actual => scalarWork("string", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$EntityName", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocLinkPlain: (value: JSDocLinkPlain<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocLinkPlain<TypedPhase>>("JSDocLinkPlain", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => sequenceWork("[string]", value.text, actual => scalarWork("string", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$EntityName", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocLinkCode: (value: JSDocLinkCode<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocLinkCode<TypedPhase>>("JSDocLinkCode", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => sequenceWork("[string]", value.text, actual => scalarWork("string", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$EntityName", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocTypeLiteral: (value: JSDocTypeLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocTypeLiteral<TypedPhase>>("JSDocTypeLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("jsDocPropertyTags", value => nullableWork(value.jsDocPropertyTags, actual => sequenceWork("[$JSDocTag]", actual, actual => syntaxReference("$JSDocTag", actual))))
    .field("isArrayType", value => scalarWork("boolean", value.isArrayType))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JSDocParameterOrPropertyTag: (value: JSDocParameterOrPropertyTag<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JSDocParameterOrPropertyTag<TypedPhase>>("JSDocParameterOrPropertyTag", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$Identifier", value.tagName))
    .field("comment", value => nullableWork(value.comment, actual => work_L_JSDocComment_.write(actual)))
    .field("name", value => syntaxReference("$EntityName", value.name))
    .field("isBracketed", value => scalarWork("boolean", value.isBracketed))
    .field("typeExpression", value => nullableWork(value.typeExpression, actual => syntaxReference("$TypeNode", actual)))
    .field("isNameFirst", value => scalarWork("boolean", value.isNameFirst))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_L_JSDocComment_: TirRecordVisitPlan<NodeList<JSDocComment<TypedPhase>>> = defineRecord<NodeList<JSDocComment<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$JSDocComment]", value.nodes, actual => syntaxReference("$JSDocComment", actual)))
    .finish());
  const work_L_JSDocTag_: TirRecordVisitPlan<NodeList<JSDocTag<TypedPhase>>> = defineRecord<NodeList<JSDocTag<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$JSDocTag]", value.nodes, actual => syntaxReference("$JSDocTag", actual)))
    .finish());
  return { work_JSDoc, work_JSDocTypeExpression, work_JSDocNonNullableType, work_JSDocNullableType, work_JSDocAllType, work_JSDocVariadicType, work_JSDocOptionalType, work_JSDocTypeTag, work_JSDocUnknownTag, work_JSDocTemplateTag, work_JSDocReturnTag, work_JSDocPublicTag, work_JSDocPrivateTag, work_JSDocProtectedTag, work_JSDocReadonlyTag, work_JSDocOverrideTag, work_JSDocDeprecatedTag, work_JSDocSeeTag, work_JSDocImplementsTag, work_JSDocAugmentsTag, work_JSDocSatisfiesTag, work_JSDocThrowsTag, work_JSDocThisTag, work_JSDocImportTag, work_JSDocCallbackTag, work_JSDocOverloadTag, work_JSDocTypedefTag, work_JSDocSignature, work_JSDocNameReference, work_JSDocText, work_JSDocLink, work_JSDocLinkPlain, work_JSDocLinkCode, work_JSDocTypeLiteral, work_JSDocParameterOrPropertyTag, work_L_JSDocComment_, work_L_JSDocTag_ };
};
