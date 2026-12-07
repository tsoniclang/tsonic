import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type {
  TypedPhase
} from "./contract.js";
import type {
  Origin
} from "../ids/contract.js";
import type {
  JsxAttribute, JsxAttributeLike, JsxAttributes, JsxChild, JsxClosingElement, JsxClosingFragment, JsxElement, JsxExpression, JsxFragment, JsxNamespacedName, JsxOpeningElement, JsxOpeningFragment, JsxSelfClosingElement, JsxSpreadAttribute, JsxText, NodeList, TextRange, TypeNode
} from "../ir-hir/contract.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { scalarWork, syntaxReference, nullableWork, sequenceWork } from "./visit-layouts.js";

export interface SyntaxJsxVisitReads {
  readonly work_L_TypeNode_: TirRecordVisitPlan<NodeList<TypeNode<TypedPhase>>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
}

export interface SyntaxJsxVisitModel {
  readonly work_JsxElement: (value: JsxElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxAttributes: (value: JsxAttributes<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxNamespacedName: (value: JsxNamespacedName<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxOpeningElement: (value: JsxOpeningElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxSelfClosingElement: (value: JsxSelfClosingElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxFragment: (value: JsxFragment<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxOpeningFragment: (value: JsxOpeningFragment<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxClosingFragment: (value: JsxClosingFragment<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxAttribute: (value: JsxAttribute<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxSpreadAttribute: (value: JsxSpreadAttribute<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxClosingElement: (value: JsxClosingElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxExpression: (value: JsxExpression<TypedPhase>) => TirTypedRecordWork;
  readonly work_JsxText: (value: JsxText<TypedPhase>) => TirTypedRecordWork;
  readonly work_L_JsxChild_: TirRecordVisitPlan<NodeList<JsxChild<TypedPhase>>>;
  readonly work_L_JsxAttributeLike_: TirRecordVisitPlan<NodeList<JsxAttributeLike<TypedPhase>>>;
}

export const createSyntaxJsxVisits = (kernel: TirVisitKernel, read: SyntaxJsxVisitReads): SyntaxJsxVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const work_JsxElement: (value: JsxElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxElement<TypedPhase>>("JsxElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("openingElement", value => syntaxReference("$JsxOpeningElement", value.openingElement))
    .field("children", value => work_L_JsxChild_.write(value.children))
    .field("closingElement", value => syntaxReference("$JsxClosingElement", value.closingElement))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxAttributes: (value: JsxAttributes<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxAttributes<TypedPhase>>("JsxAttributes", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("properties", value => work_L_JsxAttributeLike_.write(value.properties))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxNamespacedName: (value: JsxNamespacedName<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxNamespacedName<TypedPhase>>("JsxNamespacedName", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("namespace", value => syntaxReference("$Identifier", value.namespace))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxOpeningElement: (value: JsxOpeningElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxOpeningElement<TypedPhase>>("JsxOpeningElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$JsxTagNameExpression", value.tagName))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("attributes", value => syntaxReference("$JsxAttributes", value.attributes))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxSelfClosingElement: (value: JsxSelfClosingElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxSelfClosingElement<TypedPhase>>("JsxSelfClosingElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$JsxTagNameExpression", value.tagName))
    .field("typeArguments", value => nullableWork(value.typeArguments, actual => read.work_L_TypeNode_.write(actual)))
    .field("attributes", value => syntaxReference("$JsxAttributes", value.attributes))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxFragment: (value: JsxFragment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxFragment<TypedPhase>>("JsxFragment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("openingFragment", value => syntaxReference("$JsxOpeningFragment", value.openingFragment))
    .field("children", value => work_L_JsxChild_.write(value.children))
    .field("closingFragment", value => syntaxReference("$JsxClosingFragment", value.closingFragment))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxOpeningFragment: (value: JsxOpeningFragment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxOpeningFragment<TypedPhase>>("JsxOpeningFragment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxClosingFragment: (value: JsxClosingFragment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxClosingFragment<TypedPhase>>("JsxClosingFragment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxAttribute: (value: JsxAttribute<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxAttribute<TypedPhase>>("JsxAttribute", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$JsxAttributeName", value.name))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$JsxAttributeValue", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxSpreadAttribute: (value: JsxSpreadAttribute<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxSpreadAttribute<TypedPhase>>("JsxSpreadAttribute", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxClosingElement: (value: JsxClosingElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxClosingElement<TypedPhase>>("JsxClosingElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tagName", value => syntaxReference("$JsxTagNameExpression", value.tagName))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxExpression: (value: JsxExpression<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxExpression<TypedPhase>>("JsxExpression", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("dotDotDotToken", value => nullableWork(value.dotDotDotToken, actual => syntaxReference("$DotDotDotToken", actual)))
    .field("expression", value => nullableWork(value.expression, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_JsxText: (value: JsxText<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<JsxText<TypedPhase>>("JsxText", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("text", value => scalarWork("string", value.text))
    .field("tokenFlags", value => sequenceWork("[TokenFlag]", value.tokenFlags, actual => scalarWork("TokenFlag", actual)))
    .field("containsOnlyTriviaWhiteSpaces", value => scalarWork("boolean", value.containsOnlyTriviaWhiteSpaces))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_L_JsxChild_: TirRecordVisitPlan<NodeList<JsxChild<TypedPhase>>> = defineRecord<NodeList<JsxChild<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$JsxChild]", value.nodes, actual => syntaxReference("$JsxChild", actual)))
    .finish());
  const work_L_JsxAttributeLike_: TirRecordVisitPlan<NodeList<JsxAttributeLike<TypedPhase>>> = defineRecord<NodeList<JsxAttributeLike<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$JsxAttributeLike]", value.nodes, actual => syntaxReference("$JsxAttributeLike", actual)))
    .finish());
  return { work_JsxElement, work_JsxAttributes, work_JsxNamespacedName, work_JsxOpeningElement, work_JsxSelfClosingElement, work_JsxFragment, work_JsxOpeningFragment, work_JsxClosingFragment, work_JsxAttribute, work_JsxSpreadAttribute, work_JsxClosingElement, work_JsxExpression, work_JsxText, work_L_JsxChild_, work_L_JsxAttributeLike_ };
};
