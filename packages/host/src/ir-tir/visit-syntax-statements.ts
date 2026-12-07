import type { TirRecordVisitPlan } from "./visit-layouts.js";
import type { TirFormal, TirDefaultInitializer, TypedCase, TypedClassField } from "./contract.js";
import type {
  TypedBindingElement, TypedBindingPattern, TypedControlTransfer, TypedExport, TypedExportAssignment, TypedExportBinding, TypedNamespaceExport, TypedImport, TypedImportBinding, TypedIteration, TypedNamespace, TypedParameter, TypedPhase, TypedVariableList
} from "./contract.js";
import type {
  Origin
} from "../ids/contract.js";
import type {
  BindingElement, BindingPattern, BreakStatement, CaseBlock, CaseClause, CaseOrDefaultClause, CatchClause, ClassElement, ContinueStatement, DebuggerStatement, DefaultClause, DoStatement, EmptyStatement, ExportAssignment, ExportDeclaration, ExportSpecifier, ExpressionStatement, ForInStatement, ForOfStatement, ForStatement, HeritageClause, IfStatement, ImportAttribute, ImportAttributes, ImportClause, ImportDeclaration, ImportEqualsDeclaration, ImportSpecifier, LabeledStatement, MissingDeclaration, ModifierList, ModuleBlock, ModuleDeclaration, NamedExports, NamedImports, NamespaceExport, NamespaceExportDeclaration, NamespaceImport, NodeList, NotEmittedStatement, ParameterDeclaration, PropertyDeclaration, ReturnStatement, SemicolonClassElement, Statement, SwitchStatement, TextRange, ThrowStatement, TryStatement, VariableDeclaration, VariableDeclarationList, VariableStatement, WhileStatement, WithStatement
} from "../ir-hir/contract.js";
import { scalarWork, syntaxReference, nullableWork, roleSyntaxReference, sequenceWork } from "./visit-layouts.js";
import type { TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";

export interface SyntaxStatementsVisitReads {
  readonly work_L_ExportSpecifier_: TirRecordVisitPlan<NodeList<ExportSpecifier<TypedPhase>>>;
  readonly work_L_ImportAttribute_: TirRecordVisitPlan<NodeList<ImportAttribute<TypedPhase>>>;
  readonly work_L_ImportSpecifier_: TirRecordVisitPlan<NodeList<ImportSpecifier<TypedPhase>>>;
  readonly work_ModifierList: TirRecordVisitPlan<ModifierList<TypedPhase>>;
  readonly work_Origin: TirRecordVisitPlan<Origin>;
  readonly work_TextRange: TirRecordVisitPlan<TextRange>;
  readonly work_TypedBinding: TirRecordVisitPlan<TypedPhase["VariableDeclaration"]>;
  readonly work_TypedBindingElement: TirRecordVisitPlan<TypedBindingElement>;
  readonly work_TypedBindingPattern: TirRecordVisitPlan<TypedBindingPattern>;
  readonly work_TypedCase: TirRecordVisitPlan<TypedCase>;
  readonly work_TypedControlTransfer: TirRecordVisitPlan<TypedControlTransfer>;
  readonly work_TypedExport: TirRecordVisitPlan<TypedExport>;
  readonly work_TypedExportAssignment: TirRecordVisitPlan<TypedExportAssignment>;
  readonly work_TypedExportBinding: TirRecordVisitPlan<TypedExportBinding>;
  readonly work_TypedNamespaceExport: TirRecordVisitPlan<TypedNamespaceExport>;
  readonly work_TypedImport: TirRecordVisitPlan<TypedImport>;
  readonly work_TypedImportBinding: TirRecordVisitPlan<TypedImportBinding>;
  readonly work_TypedIteration: TirRecordVisitPlan<TypedIteration>;
  readonly work_TypedNamespace: TirRecordVisitPlan<TypedNamespace>;
  readonly work_TypedParameter: TirRecordVisitPlan<TypedParameter>;
  readonly work_TirDefaultInitializer: TirRecordVisitPlan<TirDefaultInitializer>;
  readonly work_TypedClassField: TirRecordVisitPlan<TypedClassField>;
  readonly work_TypedVariableList: TirRecordVisitPlan<TypedVariableList>;
}

export interface SyntaxStatementsVisitModel {
  readonly work_EmptyStatement: (value: EmptyStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_IfStatement: (value: IfStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_DoStatement: (value: DoStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_WhileStatement: (value: WhileStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ForStatement: (value: ForStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ForInStatement: (value: ForInStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ForOfStatement: (value: ForOfStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_BreakStatement: (value: BreakStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ContinueStatement: (value: ContinueStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ReturnStatement: (value: ReturnStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_WithStatement: (value: WithStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_SwitchStatement: (value: SwitchStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_CaseBlock: (value: CaseBlock<TypedPhase>) => TirTypedRecordWork;
  readonly work_CaseClause: (value: CaseClause<TypedPhase>) => TirTypedRecordWork;
  readonly work_DefaultClause: (value: DefaultClause<TypedPhase>) => TirTypedRecordWork;
  readonly work_ThrowStatement: (value: ThrowStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_TryStatement: (value: TryStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_CatchClause: (value: CatchClause<TypedPhase>) => TirTypedRecordWork;
  readonly work_DebuggerStatement: (value: DebuggerStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_LabeledStatement: (value: LabeledStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExpressionStatement: (value: ExpressionStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_VariableStatement: (value: VariableStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_VariableDeclaration: (value: VariableDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_VariableDeclarationList: (value: VariableDeclarationList<TypedPhase>) => TirTypedRecordWork;
  readonly work_BindingPattern: (value: BindingPattern<TypedPhase>) => TirTypedRecordWork;
  readonly work_TirFormal: (value: TirFormal) => TirTypedRecordWork;
  readonly work_BindingElement: (value: BindingElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_MissingDeclaration: (value: MissingDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ModuleBlock: (value: ModuleBlock<TypedPhase>) => TirTypedRecordWork;
  readonly work_NotEmittedStatement: (value: NotEmittedStatement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportDeclaration: (value: ImportDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamespaceImport: (value: NamespaceImport<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamedImports: (value: NamedImports<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExportAssignment: (value: ExportAssignment<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamespaceExportDeclaration: (value: NamespaceExportDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamespaceExport: (value: NamespaceExport<TypedPhase>) => TirTypedRecordWork;
  readonly work_NamedExports: (value: NamedExports<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExportSpecifier: (value: ExportSpecifier<TypedPhase>) => TirTypedRecordWork;
  readonly work_PropertyDeclaration: (value: PropertyDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_SemicolonClassElement: (value: SemicolonClassElement<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportAttribute: (value: ImportAttribute<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportAttributes: (value: ImportAttributes<TypedPhase>) => TirTypedRecordWork;
  readonly work_ModuleDeclaration: (value: ModuleDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportEqualsDeclaration: (value: ImportEqualsDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ExportDeclaration: (value: ExportDeclaration<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportClause: (value: ImportClause<TypedPhase>) => TirTypedRecordWork;
  readonly work_ImportSpecifier: (value: ImportSpecifier<TypedPhase>) => TirTypedRecordWork;
  readonly work_L_CaseOrDefaultClause_: TirRecordVisitPlan<NodeList<CaseOrDefaultClause<TypedPhase>>>;
  readonly work_L_Statement_: TirRecordVisitPlan<NodeList<Statement<TypedPhase>>>;
  readonly work_L_VariableDeclaration_: TirRecordVisitPlan<NodeList<VariableDeclaration<TypedPhase>>>;
  readonly work_L_BindingElement_: TirRecordVisitPlan<NodeList<BindingElement<TypedPhase>>>;
  readonly work_L_ParameterDeclaration_: TirRecordVisitPlan<NodeList<ParameterDeclaration<TypedPhase>>>;
  readonly work_L_HeritageClause_: TirRecordVisitPlan<NodeList<HeritageClause<TypedPhase>>>;
  readonly work_L_ClassElement_: TirRecordVisitPlan<NodeList<ClassElement<TypedPhase>>>;
}

export const createSyntaxStatementsVisits = (kernel: TirVisitKernel, read: SyntaxStatementsVisitReads): SyntaxStatementsVisitModel => {
  const { defineRecord, defineSyntaxRecord } = kernel;
  const work_EmptyStatement: (value: EmptyStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<EmptyStatement<TypedPhase>>("EmptyStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_IfStatement: (value: IfStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<IfStatement<TypedPhase>>("IfStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("thenStatement", value => syntaxReference("$Statement", value.thenStatement))
    .field("elseStatement", value => nullableWork(value.elseStatement, actual => syntaxReference("$Statement", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_DoStatement: (value: DoStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<DoStatement<TypedPhase>>("DoStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_WhileStatement: (value: WhileStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<WhileStatement<TypedPhase>>("WhileStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ForStatement: (value: ForStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ForStatement<TypedPhase>>("ForStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$ForInitializer", actual)))
    .field("condition", value => nullableWork(value.condition, actual => syntaxReference("$Expression", actual)))
    .field("incrementor", value => nullableWork(value.incrementor, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ForInStatement: (value: ForInStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ForInStatement<TypedPhase>>("ForInStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("awaitModifier", value => scalarWork("null", value.awaitModifier))
    .field("initializer", value => syntaxReference("$ForInitializer", value.initializer))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("tsonic", value => read.work_TypedIteration.write(value.tsonic))
    .finish());
  const work_ForOfStatement: (value: ForOfStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ForOfStatement<TypedPhase>>("ForOfStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("awaitModifier", value => nullableWork(value.awaitModifier, actual => syntaxReference("$AwaitKeyword", actual)))
    .field("initializer", value => syntaxReference("$ForInitializer", value.initializer))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("tsonic", value => read.work_TypedIteration.write(value.tsonic))
    .finish());
  const work_BreakStatement: (value: BreakStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<BreakStatement<TypedPhase>>("BreakStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("label", value => nullableWork(value.label, actual => syntaxReference("$Identifier", actual)))
    .field("tsonic", value => read.work_TypedControlTransfer.write(value.tsonic))
    .finish());
  const work_ContinueStatement: (value: ContinueStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ContinueStatement<TypedPhase>>("ContinueStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("label", value => nullableWork(value.label, actual => syntaxReference("$Identifier", actual)))
    .field("tsonic", value => read.work_TypedControlTransfer.write(value.tsonic))
    .finish());
  const work_ReturnStatement: (value: ReturnStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ReturnStatement<TypedPhase>>("ReturnStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => nullableWork(value.expression, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_WithStatement: (value: WithStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<WithStatement<TypedPhase>>("WithStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_SwitchStatement: (value: SwitchStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SwitchStatement<TypedPhase>>("SwitchStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("caseBlock", value => syntaxReference("$CaseBlock", value.caseBlock))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_CaseBlock: (value: CaseBlock<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<CaseBlock<TypedPhase>>("CaseBlock", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("clauses", value => work_L_CaseOrDefaultClause_.write(value.clauses))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_CaseClause: (value: CaseClause<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<CaseClause<TypedPhase>>("CaseClause", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("statements", value => work_L_Statement_.write(value.statements))
    .field("tsonic", value => read.work_TypedCase.write(value.tsonic))
    .finish());
  const work_DefaultClause: (value: DefaultClause<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<DefaultClause<TypedPhase>>("DefaultClause", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => scalarWork("null", value.expression))
    .field("statements", value => work_L_Statement_.write(value.statements))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ThrowStatement: (value: ThrowStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ThrowStatement<TypedPhase>>("ThrowStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_TryStatement: (value: TryStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<TryStatement<TypedPhase>>("TryStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tryBlock", value => syntaxReference("$Block", value.tryBlock))
    .field("catchClause", value => nullableWork(value.catchClause, actual => syntaxReference("$CatchClause", actual)))
    .field("finallyBlock", value => nullableWork(value.finallyBlock, actual => syntaxReference("$Block", actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_CatchClause: (value: CatchClause<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<CatchClause<TypedPhase>>("CatchClause", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("variableDeclaration", value => nullableWork(value.variableDeclaration, actual => syntaxReference("$VariableDeclaration", actual)))
    .field("block", value => syntaxReference("$Block", value.block))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_DebuggerStatement: (value: DebuggerStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<DebuggerStatement<TypedPhase>>("DebuggerStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_LabeledStatement: (value: LabeledStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<LabeledStatement<TypedPhase>>("LabeledStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("label", value => syntaxReference("$Identifier", value.label))
    .field("statement", value => syntaxReference("$Statement", value.statement))
    .field("tsonic", value => read.work_TypedControlTransfer.write(value.tsonic))
    .finish());
  const work_ExpressionStatement: (value: ExpressionStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExpressionStatement<TypedPhase>>("ExpressionStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_VariableStatement: (value: VariableStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<VariableStatement<TypedPhase>>("VariableStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("declarationList", value => syntaxReference("$VariableDeclarationList", value.declarationList))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_VariableDeclaration: (value: VariableDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<VariableDeclaration<TypedPhase>>("VariableDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$BindingName", value.name))
    .field("exclamationToken", value => nullableWork(value.exclamationToken, actual => syntaxReference("$ExclamationToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => read.work_TypedBinding.write(value.tsonic))
    .finish());
  const work_VariableDeclarationList: (value: VariableDeclarationList<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<VariableDeclarationList<TypedPhase>>("VariableDeclarationList", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("declarations", value => work_L_VariableDeclaration_.write(value.declarations))
    .field("tsonic", value => read.work_TypedVariableList.write(value.tsonic))
    .finish());
  const work_BindingPattern: (value: BindingPattern<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<BindingPattern<TypedPhase>>("BindingPattern", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elements", value => work_L_BindingElement_.write(value.elements))
    .field("tsonic", value => read.work_TypedBindingPattern.write(value.tsonic))
    .finish());
  const work_TirFormal = kernel.defineRoleRecord<TirFormal>("TirFormal", fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("dotDotDotToken", value => nullableWork(value.dotDotDotToken, actual => syntaxReference("$DotDotDotToken", actual)))
    .field("name", value => syntaxReference("$BindingName", value.name))
    .field("questionToken", value => nullableWork(value.questionToken, actual => syntaxReference("$QuestionToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("initializer", value => read.work_TirDefaultInitializer.write(value.initializer))
    .field("tsonic", value => read.work_TypedParameter.write(value.tsonic))
    .finish());
  const work_BindingElement: (value: BindingElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<BindingElement<TypedPhase>>("BindingElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("dotDotDotToken", value => nullableWork(value.dotDotDotToken, actual => syntaxReference("$DotDotDotToken", actual)))
    .field("propertyName", value => nullableWork(value.propertyName, actual => syntaxReference("$PropertyName", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$BindingName", actual)))
    .field("initializer", value => read.work_TirDefaultInitializer.write(value.initializer))
    .field("tsonic", value => read.work_TypedBindingElement.write(value.tsonic))
    .finish());
  const work_MissingDeclaration: (value: MissingDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<MissingDeclaration<TypedPhase>>("MissingDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ModuleBlock: (value: ModuleBlock<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ModuleBlock<TypedPhase>>("ModuleBlock", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("statements", value => work_L_Statement_.write(value.statements))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_NotEmittedStatement: (value: NotEmittedStatement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NotEmittedStatement<TypedPhase>>("NotEmittedStatement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ImportDeclaration: (value: ImportDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportDeclaration<TypedPhase>>("ImportDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("importClause", value => nullableWork(value.importClause, actual => syntaxReference("$ImportClause", actual)))
    .field("moduleSpecifier", value => syntaxReference("$Expression", value.moduleSpecifier))
    .field("attributes", value => nullableWork(value.attributes, actual => syntaxReference("$ImportAttributes", actual)))
    .field("tsonic", value => read.work_TypedImport.write(value.tsonic))
    .finish());
  const work_NamespaceImport: (value: NamespaceImport<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamespaceImport<TypedPhase>>("NamespaceImport", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("tsonic", value => read.work_TypedImportBinding.write(value.tsonic))
    .finish());
  const work_NamedImports: (value: NamedImports<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamedImports<TypedPhase>>("NamedImports", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elements", value => read.work_L_ImportSpecifier_.write(value.elements))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ExportAssignment: (value: ExportAssignment<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExportAssignment<TypedPhase>>("ExportAssignment", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("isExportEquals", value => scalarWork("boolean", value.isExportEquals))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("expression", value => syntaxReference("$Expression", value.expression))
    .field("tsonic", value => read.work_TypedExportAssignment.write(value.tsonic))
    .finish());
  const work_NamespaceExportDeclaration: (value: NamespaceExportDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamespaceExportDeclaration<TypedPhase>>("NamespaceExportDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("tsonic", value => read.work_TypedExportBinding.write(value.tsonic))
    .finish());
  const work_NamespaceExport: (value: NamespaceExport<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamespaceExport<TypedPhase>>("NamespaceExport", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$ModuleExportName", value.name))
    .field("tsonic", value => read.work_TypedNamespaceExport.write(value.tsonic))
    .finish());
  const work_NamedExports: (value: NamedExports<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<NamedExports<TypedPhase>>("NamedExports", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("elements", value => read.work_L_ExportSpecifier_.write(value.elements))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ExportSpecifier: (value: ExportSpecifier<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExportSpecifier<TypedPhase>>("ExportSpecifier", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("isTypeOnly", value => scalarWork("boolean", value.isTypeOnly))
    .field("propertyName", value => nullableWork(value.propertyName, actual => syntaxReference("$ModuleExportName", actual)))
    .field("name", value => syntaxReference("$ModuleExportName", value.name))
    .field("tsonic", value => read.work_TypedExportBinding.write(value.tsonic))
    .finish());
  const work_PropertyDeclaration: (value: PropertyDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<PropertyDeclaration<TypedPhase>>("PropertyDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("name", value => syntaxReference("$PropertyName", value.name))
    .field("postfixToken", value => nullableWork(value.postfixToken, actual => syntaxReference("$PostfixToken", actual)))
    .field("type", value => nullableWork(value.type, actual => syntaxReference("$TypeNode", actual)))
    .field("initializer", value => nullableWork(value.initializer, actual => syntaxReference("$Expression", actual)))
    .field("tsonic", value => read.work_TypedClassField.write(value.tsonic))
    .finish());
  const work_SemicolonClassElement: (value: SemicolonClassElement<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<SemicolonClassElement<TypedPhase>>("SemicolonClassElement", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ImportAttribute: (value: ImportAttribute<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportAttribute<TypedPhase>>("ImportAttribute", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("name", value => syntaxReference("$ImportAttributeName", value.name))
    .field("value", value => syntaxReference("$Expression", value.value))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ImportAttributes: (value: ImportAttributes<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportAttributes<TypedPhase>>("ImportAttributes", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("token", value => scalarWork("ImportAttributeToken", value.token))
    .field("attributes", value => read.work_L_ImportAttribute_.write(value.attributes))
    .field("multiLine", value => scalarWork("boolean", value.multiLine))
    .field("tsonic", value => scalarWork("null", value.tsonic))
    .finish());
  const work_ModuleDeclaration: (value: ModuleDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ModuleDeclaration<TypedPhase>>("ModuleDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("asteriskToken", value => nullableWork(value.asteriskToken, actual => syntaxReference("$AsteriskToken", actual)))
    .field("body", value => nullableWork(value.body, actual => syntaxReference("$NodeBody", actual)))
    .field("keyword", value => scalarWork("ModuleKeyword", value.keyword))
    .field("name", value => syntaxReference("$ModuleName", value.name))
    .field("tsonic", value => read.work_TypedNamespace.write(value.tsonic))
    .finish());
  const work_ImportEqualsDeclaration: (value: ImportEqualsDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportEqualsDeclaration<TypedPhase>>("ImportEqualsDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("isTypeOnly", value => scalarWork("boolean", value.isTypeOnly))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("moduleReference", value => syntaxReference("$ModuleReference", value.moduleReference))
    .field("tsonic", value => read.work_TypedImportBinding.write(value.tsonic))
    .finish());
  const work_ExportDeclaration: (value: ExportDeclaration<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ExportDeclaration<TypedPhase>>("ExportDeclaration", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("modifiers", value => nullableWork(value.modifiers, actual => read.work_ModifierList.write(actual)))
    .field("isTypeOnly", value => scalarWork("boolean", value.isTypeOnly))
    .field("exportClause", value => nullableWork(value.exportClause, actual => syntaxReference("$NamedExportBindings", actual)))
    .field("moduleSpecifier", value => nullableWork(value.moduleSpecifier, actual => syntaxReference("$Expression", actual)))
    .field("attributes", value => nullableWork(value.attributes, actual => syntaxReference("$ImportAttributes", actual)))
    .field("tsonic", value => read.work_TypedExport.write(value.tsonic))
    .finish());
  const work_ImportClause: (value: ImportClause<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportClause<TypedPhase>>("ImportClause", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("phaseModifier", value => nullableWork(value.phaseModifier, actual => scalarWork("ImportPhaseModifier", actual)))
    .field("name", value => nullableWork(value.name, actual => syntaxReference("$Identifier", actual)))
    .field("namedBindings", value => nullableWork(value.namedBindings, actual => syntaxReference("$NamedImportBindings", actual)))
    .field("tsonic", value => nullableWork(value.tsonic, actual => read.work_TypedImportBinding.write(actual)))
    .finish());
  const work_ImportSpecifier: (value: ImportSpecifier<TypedPhase>) => TirTypedRecordWork = defineSyntaxRecord<ImportSpecifier<TypedPhase>>("ImportSpecifier", value => value.kind, value => value, null, fields => fields
    .syntaxHeader(read.work_Origin, read.work_TextRange)
    .field("isTypeOnly", value => scalarWork("boolean", value.isTypeOnly))
    .field("propertyName", value => nullableWork(value.propertyName, actual => syntaxReference("$ModuleExportName", actual)))
    .field("name", value => syntaxReference("$Identifier", value.name))
    .field("tsonic", value => read.work_TypedImportBinding.write(value.tsonic))
    .finish());
  const work_L_CaseOrDefaultClause_: TirRecordVisitPlan<NodeList<CaseOrDefaultClause<TypedPhase>>> = defineRecord<NodeList<CaseOrDefaultClause<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$CaseOrDefaultClause]", value.nodes, actual => syntaxReference("$CaseOrDefaultClause", actual)))
    .finish());
  const work_L_Statement_: TirRecordVisitPlan<NodeList<Statement<TypedPhase>>> = defineRecord<NodeList<Statement<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$Statement]", value.nodes, actual => syntaxReference("$Statement", actual)))
    .finish());
  const work_L_VariableDeclaration_: TirRecordVisitPlan<NodeList<VariableDeclaration<TypedPhase>>> = defineRecord<NodeList<VariableDeclaration<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$VariableDeclaration]", value.nodes, actual => syntaxReference("$VariableDeclaration", actual)))
    .finish());
  const work_L_BindingElement_: TirRecordVisitPlan<NodeList<BindingElement<TypedPhase>>> = defineRecord<NodeList<BindingElement<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$BindingElement]", value.nodes, actual => syntaxReference("$BindingElement", actual)))
    .finish());
  const work_L_ParameterDeclaration_: TirRecordVisitPlan<NodeList<ParameterDeclaration<TypedPhase>>> = defineRecord<NodeList<ParameterDeclaration<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$TirFormal]", value.nodes, node => roleSyntaxReference("$TirFormal", { kind: "formal", node })))
    .finish());
  const work_L_HeritageClause_: TirRecordVisitPlan<NodeList<HeritageClause<TypedPhase>>> = defineRecord<NodeList<HeritageClause<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$HeritageClause]", value.nodes, actual => syntaxReference("$HeritageClause", actual)))
    .finish());
  const work_L_ClassElement_: TirRecordVisitPlan<NodeList<ClassElement<TypedPhase>>> = defineRecord<NodeList<ClassElement<TypedPhase>>>("NodeList", "NodeList", null, null, fields => fields
    .field("loc", value => read.work_TextRange.write(value.loc))
    .field("nodes", value => sequenceWork("[$ClassElement]", value.nodes, actual => syntaxReference("$ClassElement", actual)))
    .finish());
  return { work_TirFormal, work_EmptyStatement, work_IfStatement, work_DoStatement, work_WhileStatement, work_ForStatement, work_ForInStatement, work_ForOfStatement, work_BreakStatement, work_ContinueStatement, work_ReturnStatement, work_WithStatement, work_SwitchStatement, work_CaseBlock, work_CaseClause, work_DefaultClause, work_ThrowStatement, work_TryStatement, work_CatchClause, work_DebuggerStatement, work_LabeledStatement, work_ExpressionStatement, work_VariableStatement, work_VariableDeclaration, work_VariableDeclarationList, work_BindingPattern, work_BindingElement, work_MissingDeclaration, work_ModuleBlock, work_NotEmittedStatement, work_ImportDeclaration, work_NamespaceImport, work_NamedImports, work_ExportAssignment, work_NamespaceExportDeclaration, work_NamespaceExport, work_NamedExports, work_ExportSpecifier, work_PropertyDeclaration, work_SemicolonClassElement, work_ImportAttribute, work_ImportAttributes, work_ModuleDeclaration, work_ImportEqualsDeclaration, work_ExportDeclaration, work_ImportClause, work_ImportSpecifier, work_L_CaseOrDefaultClause_, work_L_Statement_, work_L_VariableDeclaration_, work_L_BindingElement_, work_L_ParameterDeclaration_, work_L_HeritageClause_, work_L_ClassElement_ };
};
