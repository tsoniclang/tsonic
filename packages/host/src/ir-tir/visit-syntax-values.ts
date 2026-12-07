import { checkedSyntaxReference, unionRecord } from "./visit-layouts.js";
import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type { TirCallArguments, TirFieldOffsetArguments, TirLayoutArguments, TirLayoutOperand, TypedCall, TypedClassConstruction, TypedValueOccurrence } from "./contract.js";
import type {
  TypedApplication, TypedBigInt, TypedBinary, TypedConditional, TypedConstruction, TypedDecorator, TypedInstantiation, TypedKeyword, TypedMember, TypedModuleReference, TypedName, TypedNumber, TypedObjectSpread, TypedOmission, TypedPhase, TypedPrefix, TypedProperty, TypedPropertyKey, TypedProtocolValue, TypedShorthand, TypedSpread, TypedString, TypedTemplate, TypedType, TypedUnary, TypedUpdate, TypedValue
} from "./contract.js";
import type {
  NodeRef, Origin
} from "../ids/contract.js";
import type {
  ArrayLiteralExpression, AsExpression, AwaitExpression, BigIntLiteral, BinaryExpression, CallExpression, ComputedPropertyName, ConditionalExpression, Decorator, DeleteExpression, ElementAccessExpression, EnumMember, ExportSpecifier, Expression, ExpressionWithTypeArguments, ExternalModuleReference, Identifier, ImportAttribute, ImportSpecifier, KeywordExpression, MetaProperty, ModifierList, NewExpression, NoSubstitutionTemplateLiteral, NodeList, NonNullExpression, NotEmittedTypeElement, NumericLiteral, ObjectLiteralElementLike, ObjectLiteralExpression, OmittedExpression, ParenthesizedExpression, PartiallyEmittedExpression, PostfixUnaryExpression, PrefixUnaryExpression, PrivateIdentifier, PropertyAccessExpression, PropertyAssignment, QualifiedName, RegularExpressionLiteral, SatisfiesExpression, ShorthandPropertyAssignment, SpreadAssignment, SpreadElement, StringLiteral, SyntaxList, SyntheticReferenceExpression, TaggedTemplateExpression, TemplateExpression, TemplateHead, TemplateLiteralTypeSpan, TemplateMiddle, TemplateSpan, TemplateTail, TextRange, Token, TypeNode, TypeOfExpression, VoidExpression, YieldExpression
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, syntaxReference, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface SyntaxValuesVisitReads {
  readonly work_NodeRef: TirRecordVisitPlan<NodeRef>;
  readonly work_L_TypeNode_: TirRecordVisitPlan<NodeList<TypeNode<TypedPhase>>>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_TypedApplication: TirRecordVisitPlan<TypedApplication>;
  readonly work_TypedCall: TirRecordVisitPlan<TypedCall>;
  readonly classConstruction: TirRecordVisitPlan<TypedClassConstruction>;
  readonly work_TypedBigInt: TirRecordVisitPlan<TypedBigInt>;
  readonly work_TypedBinary: TirRecordVisitPlan<TypedBinary>;
  readonly work_TypedConditional: TirRecordVisitPlan<TypedConditional>;
  readonly work_TypedConstruction: TirRecordVisitPlan<TypedConstruction>;
  readonly work_TypedDecorator: TirRecordVisitPlan<TypedDecorator>;
  readonly work_TypedInstantiation: TirRecordVisitPlan<TypedInstantiation>;
  readonly work_TypedKeyword: TirRecordVisitPlan<TypedKeyword>;
  readonly work_TypedMember: TirRecordVisitPlan<TypedMember>;
  readonly work_TypedElement: TirRecordVisitPlan<import("./contract.js").TypedElement>;
  readonly work_TypedModuleReference: TirRecordVisitPlan<TypedModuleReference>;
  readonly work_TypedName: TirRecordVisitPlan<TypedName>;
  readonly work_TypedNumber: TirRecordVisitPlan<TypedNumber>;
  readonly work_TypedObjectSpread: TirRecordVisitPlan<TypedObjectSpread>;
  readonly work_TypedOmission: TirRecordVisitPlan<TypedOmission>;
  readonly work_TypedPrefix: TirRecordVisitPlan<TypedPrefix>;
  readonly work_TypedProperty: TirRecordVisitPlan<TypedProperty>;
  readonly work_TypedPropertyKey: TirRecordVisitPlan<TypedPropertyKey>;
  readonly work_TypedProtocolValue: TirRecordVisitPlan<TypedProtocolValue>;
  readonly work_TypedShorthand: TirRecordVisitPlan<TypedShorthand>;
  readonly work_TypedSpread: TirRecordVisitPlan<TypedSpread>;
  readonly work_TypedString: TirRecordVisitPlan<TypedString>;
  readonly work_TypedTemplate: TirRecordVisitPlan<TypedTemplate>;
  readonly work_TypedType: TirRecordVisitPlan<TypedType>;
  readonly work_TypedUnary: TirRecordVisitPlan<TypedUnary>;
  readonly work_TypedUpdate: TirRecordVisitPlan<TypedUpdate>;
  readonly work_TypedValue: TirRecordVisitPlan<TypedValue>;
  readonly work_TypedValueOccurrence: TirRecordVisitPlan<TypedValueOccurrence>;
}

export interface SyntaxValuesVisitModel {
  readonly work_SyntaxList: (value: SyntaxList<TypedPhase>) => TirTypedRecordWork;
  readonly work_Token: (value: Token<TypedPhase>) => TirTypedRecordWork;
  readonly work_Identifier: (value: Identifier<TypedPhase>) => TirTypedRecordWork;
  readonly work_PrivateIdentifier: (value: PrivateIdentifier<TypedPhase>) => TirTypedRecordWork;
  readonly work_QualifiedName: (value: QualifiedName<TypedPhase>) => TirTypedRecordWork;
  readonly work_ComputedPropertyName: (value: ComputedPropertyName<TypedPhase>) => TirTypedRecordWork;
  readonly work_Decorator: (value: Decorator<TypedPhase>) => TirTypedRecordWork;
  readonly work_NotEmittedTypeElement: (value: NotEmittedTypeElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExternalModuleReference: (value: ExternalModuleReference<TypedPhase>) => TirTypedRecordWork;
  readonly work_OmittedExpression: (value: OmittedExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_KeywordExpression: (value: KeywordExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_StringLiteral: (value: StringLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_NumericLiteral: (value: NumericLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_BigIntLiteral: (value: BigIntLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_RegularExpressionLiteral: (value: RegularExpressionLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_NoSubstitutionTemplateLiteral: (value: NoSubstitutionTemplateLiteral<TypedPhase>) => TirTypedRecordWork;
  readonly work_BinaryExpression: (value: BinaryExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_PrefixUnaryExpression: (value: PrefixUnaryExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_PostfixUnaryExpression: (value: PostfixUnaryExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_YieldExpression: (value: YieldExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_AsExpression: (value: AsExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_SatisfiesExpression: (value: SatisfiesExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ConditionalExpression: (value: ConditionalExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_PropertyAccessExpression: (value: PropertyAccessExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ElementAccessExpression: (value: ElementAccessExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_CallExpression: (value: CallExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_NewExpression: (value: NewExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_MetaProperty: (value: MetaProperty<TypedPhase>) => TirTypedRecordWork;
  readonly work_NonNullExpression: (value: NonNullExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_SpreadElement: (value: SpreadElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateExpression: (value: TemplateExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateSpan: (value: TemplateSpan<TypedPhase>) => TirTypedRecordWork;
  readonly work_TaggedTemplateExpression: (value: TaggedTemplateExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ParenthesizedExpression: (value: ParenthesizedExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ArrayLiteralExpression: (value: ArrayLiteralExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ObjectLiteralExpression: (value: ObjectLiteralExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_SpreadAssignment: (value: SpreadAssignment<TypedPhase>) => TirTypedRecordWork;
  readonly work_PropertyAssignment: (value: PropertyAssignment<TypedPhase>) => TirTypedRecordWork;
  readonly work_ShorthandPropertyAssignment: (value: ShorthandPropertyAssignment<TypedPhase>) => TirTypedRecordWork;
  readonly work_DeleteExpression: (value: DeleteExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_TypeOfExpression: (value: TypeOfExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_VoidExpression: (value: VoidExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_AwaitExpression: (value: AwaitExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExpressionWithTypeArguments: (value: ExpressionWithTypeArguments<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateHead: (value: TemplateHead<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateMiddle: (value: TemplateMiddle<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateTail: (value: TemplateTail<TypedPhase>) => TirTypedRecordWork;
  readonly work_TemplateLiteralTypeSpan: (value: TemplateLiteralTypeSpan<TypedPhase>) => TirTypedRecordWork;
  readonly work_PartiallyEmittedExpression: (value: PartiallyEmittedExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_SyntheticReferenceExpression: (value: SyntheticReferenceExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_L_EnumMember_: TirRecordVisitPlan<NodeList<EnumMember<TypedPhase>>>;
  readonly work_L_ImportSpecifier_: TirRecordVisitPlan<NodeList<ImportSpecifier<TypedPhase>>>;
  readonly work_L_ExportSpecifier_: TirRecordVisitPlan<NodeList<ExportSpecifier<TypedPhase>>>;
  readonly work_L_Expression_: TirRecordVisitPlan<NodeList<Expression<TypedPhase>>>;
  readonly work_L_TemplateSpan_: TirRecordVisitPlan<NodeList<TemplateSpan<TypedPhase>>>;
  readonly work_L_ObjectLiteralElementLike_: TirRecordVisitPlan<NodeList<ObjectLiteralElementLike<TypedPhase>>>;
  readonly work_L_ImportAttribute_: TirRecordVisitPlan<NodeList<ImportAttribute<TypedPhase>>>;
}

export const createSyntaxValuesVisits = (kernel: TirVisitKernel, read: SyntaxValuesVisitReads): SyntaxValuesVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const work_SyntaxList: (value: SyntaxList<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SyntaxList<TypedPhase>>("SyntaxList", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("children", value => sequenceWork("[$SyntaxNode]", value.children, actual => syntaxReference("$SyntaxNode", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_Token: (value: Token<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<Token<TypedPhase>>("Token", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_Identifier: (value: Identifier<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<Identifier<TypedPhase>>("Identifier", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tsonic", value => read.work_TypedName.write(value.tsonic))
    .finish());
  const work_PrivateIdentifier: (value: PrivateIdentifier<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PrivateIdentifier<TypedPhase>>("PrivateIdentifier", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tsonic", value => read.work_TypedName.write(value.tsonic))
    .finish());
  const work_QualifiedName: (value: QualifiedName<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<QualifiedName<TypedPhase>>("QualifiedName", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("left", value => syntaxReference("$EntityName", value.left))
    .field("right", value => syntaxReference("$Identifier", value.right))
    .field("tsonic", value => read.work_TypedName.write(value.tsonic))
    .finish());
  const work_ComputedPropertyName: (value: ComputedPropertyName<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ComputedPropertyName<TypedPhase>>("ComputedPropertyName", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedPropertyKey.write(value.tsonic))
    .finish());
  const work_Decorator: (value: Decorator<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<Decorator<TypedPhase>>("Decorator", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$LeftHandSideExpression", value.expression))
    .field("tsonic", value => read.work_TypedDecorator.write(value.tsonic))
    .finish());
  const work_NotEmittedTypeElement: (value: NotEmittedTypeElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NotEmittedTypeElement<TypedPhase>>("NotEmittedTypeElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ExternalModuleReference: (value: ExternalModuleReference<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExternalModuleReference<TypedPhase>>("ExternalModuleReference", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedModuleReference.write(value.tsonic))
    .finish());
  const work_OmittedExpression: (value: OmittedExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<OmittedExpression<TypedPhase>>("OmittedExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => read.work_TypedOmission.write(value.tsonic))
    .finish());
  const work_KeywordExpression: (value: KeywordExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<KeywordExpression<TypedPhase>>("KeywordExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => read.work_TypedKeyword.write(value.tsonic))
    .finish());
  const work_StringLiteral: (value: StringLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<StringLiteral<TypedPhase>>("StringLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => read.work_TypedString.write(value.tsonic))
    .finish());
  const work_NumericLiteral: (value: NumericLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NumericLiteral<TypedPhase>>("NumericLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => read.work_TypedNumber.write(value.tsonic))
    .finish());
  const work_BigIntLiteral: (value: BigIntLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<BigIntLiteral<TypedPhase>>("BigIntLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => read.work_TypedBigInt.write(value.tsonic))
    .finish());
  const work_RegularExpressionLiteral: (value: RegularExpressionLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<RegularExpressionLiteral<TypedPhase>>("RegularExpressionLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => read.work_TypedValue.write(value.tsonic))
    .finish());
  const work_NoSubstitutionTemplateLiteral: (value: NoSubstitutionTemplateLiteral<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NoSubstitutionTemplateLiteral<TypedPhase>>("NoSubstitutionTemplateLiteral", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("rawText", value => scalarWork("string", value.rawText))
    .field("templateFlags", value => sequenceWork("[TokenFlag]", value.templateFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => read.work_TypedString.write(value.tsonic))
    .finish());
  const work_BinaryExpression: (value: BinaryExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<BinaryExpression<TypedPhase>>("BinaryExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("left", value => syntaxReference("$Expression", value.left))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("operatorToken", value => syntaxReference("$BinaryOperatorToken", value.operatorToken))
    .field("right", value => syntaxReference("$Expression", value.right))
    .field("tsonic", value => read.work_TypedBinary.write(value.tsonic))
    .finish());
  const work_PrefixUnaryExpression: (value: PrefixUnaryExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PrefixUnaryExpression<TypedPhase>>("PrefixUnaryExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("operator", value => scalarWork("PrefixOperator", value.operator))
    .field("operand", value => syntaxReference("$Expression", value.operand))
    .field("tsonic", value => read.work_TypedPrefix.write(value.tsonic))
    .finish());
  const work_PostfixUnaryExpression: (value: PostfixUnaryExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PostfixUnaryExpression<TypedPhase>>("PostfixUnaryExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("operand", value => syntaxReference("$Expression", value.operand))
    .field("operator", value => scalarWork("PostfixOperator", value.operator))
    .field("tsonic", value => read.work_TypedUpdate.write(value.tsonic))
    .finish());
  const work_YieldExpression: (value: YieldExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<YieldExpression<TypedPhase>>("YieldExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("expression", value => nullableWork(value.expression, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => read.work_TypedProtocolValue.write(value.tsonic))
    .finish());
  const work_AsExpression: (value: AsExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<AsExpression<TypedPhase>>("AsExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedValue.write(value.tsonic))
    .finish());
  const work_SatisfiesExpression: (value: SatisfiesExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SatisfiesExpression<TypedPhase>>("SatisfiesExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("tsonic", value => read.work_TypedValue.write(value.tsonic))
    .finish());
  const work_ConditionalExpression: (value: ConditionalExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ConditionalExpression<TypedPhase>>("ConditionalExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("condition", value => syntaxReference("$Expression", value.condition))
    .field("questionToken", value => syntaxReference("$QuestionToken", value.questionToken))
    .field("whenTrue", value => syntaxReference("$Expression", value.whenTrue))
    .field("colonToken", value => syntaxReference("$ColonToken", value.colonToken))
    .field("whenFalse", value => syntaxReference("$Expression", value.whenFalse))
    .field("tsonic", value => read.work_TypedConditional.write(value.tsonic))
    .finish());
  const work_PropertyAccessExpression: (value: PropertyAccessExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PropertyAccessExpression<TypedPhase>>("PropertyAccessExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("questionDotToken", value => nullableWork(value.questionDotToken, actual => syntaxReference("$QuestionDotToken", actual)))
    .field("name", value => syntaxReference("$MemberName", value.name))
    .field("tsonic", value => read.work_TypedMember.write(value.tsonic))
    .finish());
  const work_ElementAccessExpression: (value: ElementAccessExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ElementAccessExpression<TypedPhase>>("ElementAccessExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("questionDotToken", value => nullableWork(value.questionDotToken, actual => syntaxReference("$QuestionDotToken", actual)))
    .field("argumentExpression", value => syntaxReference("$Expression", value.argumentExpression))
    .field("tsonic", value => read.work_TypedElement.write(value.tsonic))
    .finish());
  const layoutOperand = defineRecord<TirLayoutOperand>("TirLayoutOperand", "TirLayoutOperand", null, null, fields => fields
    .field("source", value => read.work_NodeRef.write(value.source))
    .field("root", value => syntaxReference("$Expression", value.root))
    .finish());
  const layoutArguments = defineRecord<TirLayoutArguments>("TirCallArguments", "layout-quote", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("descriptor", value => checkedSyntaxReference("$CheckedLayoutDescriptor", value.descriptor))
    .field("operands", value => sequenceWork("[TirLayoutOperand]", value.operands, layoutOperand.write))
    .finish());
  const fieldOffsetArguments = defineRecord<TirFieldOffsetArguments>("TirCallArguments", "field-offset-quote", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("layout", value => syntaxReference("$Expression", value.layout))
    .field("selector", value => checkedSyntaxReference("$CheckedLayoutSelector", value.selector))
    .finish());
  const callArguments = unionRecord<TirCallArguments>(value => !("kind" in value) ? work_L_Expression_.write(value) : value.kind === "layout-quote"
      ? layoutArguments.write(value) : fieldOffsetArguments.write(value));
  const work_CallExpression: (value: CallExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<CallExpression<TypedPhase>>("CallExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("questionDotToken", value => nullableWork(value.questionDotToken, actual => syntaxReference("$QuestionDotToken", actual)))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("arguments", value => callArguments.write(value.arguments))
    .field("tsonic", value => read.work_TypedCall.write(value.tsonic))
    .finish());
  const work_NewExpression: (value: NewExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NewExpression<TypedPhase>>("NewExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("arguments", value => nullableWork(value.arguments, actual => work_L_Expression_.write(actual)))
    .field("tsonic", value => read.classConstruction.write(value.tsonic))
    .finish());
  const work_MetaProperty: (value: MetaProperty<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<MetaProperty<TypedPhase>>("MetaProperty", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("keywordToken", value => scalarWork("MetaKeyword", value.keywordToken))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("tsonic", value => read.work_TypedValue.write(value.tsonic))
    .finish());
  const work_NonNullExpression: (value: NonNullExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NonNullExpression<TypedPhase>>("NonNullExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedValueOccurrence.write(value.tsonic))
    .finish());
  const work_SpreadElement: (value: SpreadElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SpreadElement<TypedPhase>>("SpreadElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedSpread.write(value.tsonic))
    .finish());
  const work_TemplateExpression: (value: TemplateExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateExpression<TypedPhase>>("TemplateExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("head", value => syntaxReference("$TemplateHead", value.head))
    .field("templateSpans", value => work_L_TemplateSpan_.write(value.templateSpans))
    .field("tsonic", value => read.work_TypedTemplate.write(value.tsonic))
    .finish());
  const work_TemplateSpan: (value: TemplateSpan<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateSpan<TypedPhase>>("TemplateSpan", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("literal", value => syntaxReference("$TemplateMiddleOrTail", value.literal))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_TaggedTemplateExpression: (value: TaggedTemplateExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TaggedTemplateExpression<TypedPhase>>("TaggedTemplateExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tag", value => syntaxReference("$Expression", value.tag))
    .field("questionDotToken", value => nullableWork(value.questionDotToken, actual => syntaxReference("$QuestionDotToken", actual)))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("template", value => syntaxReference("$TemplateLiteral", value.template))
    .field("tsonic", value => read.work_TypedApplication.write(value.tsonic))
    .finish());
  const work_ParenthesizedExpression: (value: ParenthesizedExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ParenthesizedExpression<TypedPhase>>("ParenthesizedExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedValueOccurrence.write(value.tsonic))
    .finish());
  const work_ArrayLiteralExpression: (value: ArrayLiteralExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ArrayLiteralExpression<TypedPhase>>("ArrayLiteralExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elements", value => work_L_Expression_.write(value.elements))
    .field("multiLine", value => scalarWork("boolean", value.multiLine))
    .field("tsonic", value => read.work_TypedConstruction.write(value.tsonic))
    .finish());
  const work_ObjectLiteralExpression: (value: ObjectLiteralExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ObjectLiteralExpression<TypedPhase>>("ObjectLiteralExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("properties", value => work_L_ObjectLiteralElementLike_.write(value.properties))
    .field("multiLine", value => scalarWork("boolean", value.multiLine))
    .field("tsonic", value => read.work_TypedConstruction.write(value.tsonic))
    .finish());
  const work_SpreadAssignment: (value: SpreadAssignment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SpreadAssignment<TypedPhase>>("SpreadAssignment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedObjectSpread.write(value.tsonic))
    .finish());
  const work_PropertyAssignment: (value: PropertyAssignment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PropertyAssignment<TypedPhase>>("PropertyAssignment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("initializer", value => syntaxReference("$Expression", value.initializer))
    .field("tsonic", value => read.work_TypedProperty.write(value.tsonic))
    .finish());
  const work_ShorthandPropertyAssignment: (value: ShorthandPropertyAssignment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ShorthandPropertyAssignment<TypedPhase>>("ShorthandPropertyAssignment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("equalsToken", value => nullableWork(value.equalsToken, actual => syntaxReference("$EqualsToken", actual)))
    .field("objectAssignmentInitializer", value => nullableWork(value.objectAssignmentInitializer, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => read.work_TypedShorthand.write(value.tsonic))
    .finish());
  const work_DeleteExpression: (value: DeleteExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<DeleteExpression<TypedPhase>>("DeleteExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedUnary.write(value.tsonic))
    .finish());
  const work_TypeOfExpression: (value: TypeOfExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TypeOfExpression<TypedPhase>>("TypeOfExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedUnary.write(value.tsonic))
    .finish());
  const work_VoidExpression: (value: VoidExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<VoidExpression<TypedPhase>>("VoidExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedUnary.write(value.tsonic))
    .finish());
  const work_AwaitExpression: (value: AwaitExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<AwaitExpression<TypedPhase>>("AwaitExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedProtocolValue.write(value.tsonic))
    .finish());
  const work_ExpressionWithTypeArguments: (value: ExpressionWithTypeArguments<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExpressionWithTypeArguments<TypedPhase>>("ExpressionWithTypeArguments", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("tsonic", value => read.work_TypedInstantiation.write(value.tsonic))
    .finish());
  const work_TemplateHead: (value: TemplateHead<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateHead<TypedPhase>>("TemplateHead", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("rawText", value => scalarWork("string", value.rawText))
    .field("templateFlags", value => sequenceWork("[TokenFlag]", value.templateFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_TemplateMiddle: (value: TemplateMiddle<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateMiddle<TypedPhase>>("TemplateMiddle", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("rawText", value => scalarWork("string", value.rawText))
    .field("templateFlags", value => sequenceWork("[TokenFlag]", value.templateFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_TemplateTail: (value: TemplateTail<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateTail<TypedPhase>>("TemplateTail", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("rawText", value => scalarWork("string", value.rawText))
    .field("templateFlags", value => sequenceWork("[TokenFlag]", value.templateFlags, actual => scalarWork("TokenFlag", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_TemplateLiteralTypeSpan: (value: TemplateLiteralTypeSpan<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TemplateLiteralTypeSpan<TypedPhase>>("TemplateLiteralTypeSpan", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("type", value => syntaxReference("$TypeNode", value.type))
    .field("literal", value => syntaxReference("$TemplateMiddleOrTail", value.literal))
    .field("tsonic", value => read.work_TypedType.write(value.tsonic))
    .finish());
  const work_PartiallyEmittedExpression: (value: PartiallyEmittedExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PartiallyEmittedExpression<TypedPhase>>("PartiallyEmittedExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_SyntheticReferenceExpression: (value: SyntheticReferenceExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SyntheticReferenceExpression<TypedPhase>>("SyntheticReferenceExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("thisArg", value => syntaxReference("$Expression", value.thisArg))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_L_EnumMember_: TirRecordVisitPlan<NodeList<EnumMember<TypedPhase>>> = defineRecord<NodeList<EnumMember<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$EnumMember]", value.nodes, actual => syntaxReference("$EnumMember", actual)))
    .finish());
  const work_L_ImportSpecifier_: TirRecordVisitPlan<NodeList<ImportSpecifier<TypedPhase>>> = defineRecord<NodeList<ImportSpecifier<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ImportSpecifier]", value.nodes, actual => syntaxReference("$ImportSpecifier", actual)))
    .finish());
  const work_L_ExportSpecifier_: TirRecordVisitPlan<NodeList<ExportSpecifier<TypedPhase>>> = defineRecord<NodeList<ExportSpecifier<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ExportSpecifier]", value.nodes, actual => syntaxReference("$ExportSpecifier", actual)))
    .finish());
  const work_L_Expression_: TirRecordVisitPlan<NodeList<Expression<TypedPhase>>> = defineRecord<NodeList<Expression<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$Expression]", value.nodes, actual => syntaxReference("$Expression", actual)))
    .finish());
  const work_L_TemplateSpan_: TirRecordVisitPlan<NodeList<TemplateSpan<TypedPhase>>> = defineRecord<NodeList<TemplateSpan<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TemplateSpan]", value.nodes, actual => syntaxReference("$TemplateSpan", actual)))
    .finish());
  const work_L_ObjectLiteralElementLike_: TirRecordVisitPlan<NodeList<ObjectLiteralElementLike<TypedPhase>>> = defineRecord<NodeList<ObjectLiteralElementLike<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ObjectLiteralElementLike]", value.nodes, actual => syntaxReference("$ObjectLiteralElementLike", actual)))
    .finish());
  const work_L_ImportAttribute_: TirRecordVisitPlan<NodeList<ImportAttribute<TypedPhase>>> = defineRecord<NodeList<ImportAttribute<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ImportAttribute]", value.nodes, actual => syntaxReference("$ImportAttribute", actual)))
    .finish());
  return { work_SyntaxList, work_Token, work_Identifier, work_PrivateIdentifier, work_QualifiedName, work_ComputedPropertyName, work_Decorator, work_NotEmittedTypeElement, work_ExternalModuleReference, work_OmittedExpression, work_KeywordExpression, work_StringLiteral, work_NumericLiteral, work_BigIntLiteral, work_RegularExpressionLiteral, work_NoSubstitutionTemplateLiteral, work_BinaryExpression, work_PrefixUnaryExpression, work_PostfixUnaryExpression, work_YieldExpression, work_AsExpression, work_SatisfiesExpression, work_ConditionalExpression, work_PropertyAccessExpression, work_ElementAccessExpression, work_CallExpression, work_NewExpression, work_MetaProperty, work_NonNullExpression, work_SpreadElement, work_TemplateExpression, work_TemplateSpan, work_TaggedTemplateExpression, work_ParenthesizedExpression, work_ArrayLiteralExpression, work_ObjectLiteralExpression, work_SpreadAssignment, work_PropertyAssignment, work_ShorthandPropertyAssignment, work_DeleteExpression, work_TypeOfExpression, work_VoidExpression, work_AwaitExpression, work_ExpressionWithTypeArguments, work_TemplateHead, work_TemplateMiddle, work_TemplateTail, work_TemplateLiteralTypeSpan, work_PartiallyEmittedExpression, work_SyntheticReferenceExpression, work_L_EnumMember_, work_L_ImportSpecifier_, work_L_ExportSpecifier_, work_L_Expression_, work_L_TemplateSpan_, work_L_ObjectLiteralElementLike_, work_L_ImportAttribute_ };
};
