import { Error, invalidRange, isUint32, type uint32, is, type ImplicitlyCopyable } from "../platform/core.js";
// Only the checker, reader and stages awaiting migration use these projections.
// test/architecture/legacy.ts lists every caller. Remove this file with the last one.
import type { Syntax } from "./tree.js";
import { Id } from "../base/id.js";
import type { NameId, NodeId } from "./node.js";
import type { Child, Siblings } from "./children.js";
import { type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement } from "./operators.js";

import { Primitive, StaticAtom, Modifier, Literal, LoopExit } from "./leaves.js";
import type { FunctionModifier } from "./modifier.js";
import { Arrow, Binary, Call, Conditional, Construct, Index, Member, Unary } from "./expression.js";
import { Assignment, Block, Branch, Evaluation, Finalizer, ForLoop, Handler, Local, Protected, Return,
    Uninitialized, WhileLoop } from "./statement.js";
import { FunctionType, GroupedType, NegativeArgument, TypeApplication, TypeParameter, TypeSequence, UnionType } from "./type-syntax.js";
import { Constructor, Contract, Decorator, Field, Link, ModuleConstant, ModuleList, OperatorKey, Parameter,
    Routine, TypeAlias } from "./declaration.js";

import { Module, Identifier, ModulePath, TextLiteral, type Production } from "./production.js";
import type { NodeKind } from "../platform/vocabulary.js";

// Compatibility for the outgoing checker and reader only.
class SyntaxForm implements ImplicitlyCopyable {
    readonly label: NodeKind;

    constructor(label: NodeKind) { this.label = label; }
    same(other: SyntaxForm): boolean { return this.label === other.label; }

    name(): boolean {
        return this.same(formOperatorBase) || this.same(formReceiverName) || this.same(formMemberName)
            || this.same(formConstructorName) || this.same(formDecoratorName) || this.same(formLinkName)
            || this.same(formBindingName) || this.same(formTypeName) || this.same(formTypeHead)
            || this.same(formValueName);
    }

    moduleDeclaration(): boolean {
        return this.same(formClass) || this.same(formInterface) || this.same(formTypeAlias)
            || this.same(formModuleConstant) || this.same(formFunction) || this.same(formExternalFunction);
    }

    memberDeclaration(): boolean {
        return this.same(formRequirement) || this.same(formField) || this.same(formConstructor)
            || this.same(formMethod) || this.same(formStaticMethod);
    }

    callable(): boolean {
        return this.same(formFunction) || this.same(formExternalFunction) || this.same(formMethod)
            || this.same(formStaticMethod) || this.same(formRequirement);
    }
}

export type { SyntaxForm };

export const formModule = new SyntaxForm("Module");
export const formOperatorBase = new SyntaxForm("OperatorBase");
export const formReceiverName = new SyntaxForm("ReceiverName");
export const formMemberName = new SyntaxForm("MemberName");
export const formConstructorName = new SyntaxForm("ConstructorName");
export const formDecoratorName = new SyntaxForm("DecoratorName");
export const formLinkName = new SyntaxForm("LinkName");
export const formBindingName = new SyntaxForm("BindingName");
export const formTypeName = new SyntaxForm("TypeName");
export const formTypeHead = new SyntaxForm("TypeHead");
export const formValueName = new SyntaxForm("ValueName");
export const formStringLiteral = new SyntaxForm("StringLiteral");
export const formModulePath = new SyntaxForm("ModulePath");
export const formSelfType = new SyntaxForm("SelfType");
export const formVoidType = new SyntaxForm("VoidType");
export const formBooleanType = new SyntaxForm("BooleanType");
export const formStringType = new SyntaxForm("StringType");
export const formNeverType = new SyntaxForm("NeverType");
export const formNullType = new SyntaxForm("NullType");
export const formUndefinedType = new SyntaxForm("UndefinedType");
export const formIntegerArgument = new SyntaxForm("IntegerArgument");
export const formMagnitude = new SyntaxForm("Magnitude");
export const formTrueArgument = new SyntaxForm("TrueArgument");
export const formFalseArgument = new SyntaxForm("FalseArgument");
export const formStatic = new SyntaxForm("Static");
export const formPrivate = new SyntaxForm("Private");
export const formPublic = new SyntaxForm("Public");
export const formReadonly = new SyntaxForm("Readonly");
export const formThis = new SyntaxForm("This");
export const formIntegerLiteral = new SyntaxForm("IntegerLiteral");
export const formFloatLiteral = new SyntaxForm("FloatLiteral");
export const formTrueLiteral = new SyntaxForm("TrueLiteral");
export const formFalseLiteral = new SyntaxForm("FalseLiteral");
export const formNullLiteral = new SyntaxForm("NullLiteral");
export const formTry = new SyntaxForm("Try");
export const formCatch = new SyntaxForm("Catch");
export const formFinally = new SyntaxForm("Finally");
export const formBlock = new SyntaxForm("Block");
export const formIf = new SyntaxForm("If");
export const formFor = new SyntaxForm("For");
export const formWhile = new SyntaxForm("While");
export const formBreak = new SyntaxForm("Break");
export const formContinue = new SyntaxForm("Continue");
export const formReturn = new SyntaxForm("Return");
export const formExpressionStatement = new SyntaxForm("ExpressionStatement");
export const formThrow = new SyntaxForm("Throw");
export const formYield = new SyntaxForm("Yield");
export const formUsing = new SyntaxForm("Using");
export const formLet = new SyntaxForm("Let");
export const formConst = new SyntaxForm("Const");
export const formUninitializedLet = new SyntaxForm("UninitializedLet");
export const formForUpdate = new SyntaxForm("ForUpdate");
export const formModuleConstant = new SyntaxForm("ModuleConstant");
export const formAssign = new SyntaxForm("Assign");
export const formPlusAssign = new SyntaxForm("PlusAssign");
export const formMinusAssign = new SyntaxForm("MinusAssign");
export const formStarAssign = new SyntaxForm("StarAssign");
export const formSlashAssign = new SyntaxForm("SlashAssign");
export const formPercentAssign = new SyntaxForm("PercentAssign");
export const formXorAssign = new SyntaxForm("XorAssign");
export const formAmpAssign = new SyntaxForm("AmpAssign");
export const formPipeAssign = new SyntaxForm("PipeAssign");
export const formShiftLeftAssign = new SyntaxForm("ShiftLeftAssign");
export const formShiftRightAssign = new SyntaxForm("ShiftRightAssign");
export const formFunction = new SyntaxForm("Function");
export const formExternalFunction = new SyntaxForm("ExternalFunction");
export const formMethod = new SyntaxForm("Method");
export const formStaticMethod = new SyntaxForm("StaticMethod");
export const formRequirement = new SyntaxForm("Requirement");
export const formCatchParameter = new SyntaxForm("CatchParameter");
export const formArrowParameter = new SyntaxForm("ArrowParameter");
export const formNegativeArgument = new SyntaxForm("NegativeArgument");
export const formOperatorKey = new SyntaxForm("OperatorKey");
export const formInterface = new SyntaxForm("Interface");
export const formImplements = new SyntaxForm("Implements");
export const formReceiverParameter = new SyntaxForm("ReceiverParameter");
export const formMember = new SyntaxForm("Member");
export const formField = new SyntaxForm("Field");
export const formConstructor = new SyntaxForm("Constructor");
export const formConstructorTarget = new SyntaxForm("ConstructorTarget");
export const formDecorator = new SyntaxForm("Decorator");
export const formClass = new SyntaxForm("Class");
export const formImport = new SyntaxForm("Import");
export const formTypeImport = new SyntaxForm("TypeImport");
export const formExportList = new SyntaxForm("ExportList");
export const formTypeExport = new SyntaxForm("TypeExport");
export const formLink = new SyntaxForm("Link");
export const formTypeLink = new SyntaxForm("TypeLink");
export const formAwait = new SyntaxForm("Await");
export const formArrow = new SyntaxForm("Arrow");
export const formConstruct = new SyntaxForm("Construct");
export const formCall = new SyntaxForm("Call");
export const formIndex = new SyntaxForm("Index");
export const formGroupedExpression = new SyntaxForm("GroupedExpression");
export const formLogicalNot = new SyntaxForm("LogicalNot");
export const formComplement = new SyntaxForm("Complement");
export const formUnaryPlus = new SyntaxForm("UnaryPlus");
export const formUnaryMinus = new SyntaxForm("UnaryMinus");
export const formConditional = new SyntaxForm("Conditional");
export const formAdd = new SyntaxForm("Add");
export const formSubtract = new SyntaxForm("Subtract");
export const formMultiply = new SyntaxForm("Multiply");
export const formDivide = new SyntaxForm("Divide");
export const formRemainder = new SyntaxForm("Remainder");
export const formBitAnd = new SyntaxForm("BitAnd");
export const formBitOr = new SyntaxForm("BitOr");
export const formBitXor = new SyntaxForm("BitXor");
export const formShiftLeft = new SyntaxForm("ShiftLeft");
export const formShiftRight = new SyntaxForm("ShiftRight");
export const formLess = new SyntaxForm("Less");
export const formLessEqual = new SyntaxForm("LessEqual");
export const formGreater = new SyntaxForm("Greater");
export const formGreaterEqual = new SyntaxForm("GreaterEqual");
export const formCoalesce = new SyntaxForm("Coalesce");
export const formLogicalAnd = new SyntaxForm("LogicalAnd");
export const formLogicalOr = new SyntaxForm("LogicalOr");
export const formStrictEqual = new SyntaxForm("StrictEqual");
export const formStrictNotEqual = new SyntaxForm("StrictNotEqual");
export const formParameter = new SyntaxForm("Parameter");
export const formGroupedType = new SyntaxForm("GroupedType");
export const formUnionType = new SyntaxForm("UnionType");
export const formOriginMap = new SyntaxForm("OriginMap");
export const formOriginField = new SyntaxForm("OriginField");
export const formFunctionType = new SyntaxForm("FunctionType");
export const formSignatureInput = new SyntaxForm("SignatureInput");
export const formTypeAlias = new SyntaxForm("TypeAlias");
export const formTypeApplication = new SyntaxForm("TypeApplication");
export const formTypeArguments = new SyntaxForm("TypeArguments");
export const formTypeParameters = new SyntaxForm("TypeParameters");
export const formTypeParameter = new SyntaxForm("TypeParameter");

export function formOf(data: Production): SyntaxForm {
    if (is<Module>(data)) return formModule;
    if (is<Literal>(data)) return new SyntaxForm(data.label);
    if (is<Modifier>(data)) return new SyntaxForm(data.label);
    if (is<LoopExit>(data)) return new SyntaxForm(data.label);
    if (is<Primitive>(data)) return new SyntaxForm(data.label);
    if (is<StaticAtom>(data)) return new SyntaxForm(data.label);
    if (is<ModulePath>(data)) return formModulePath;
    if (is<TextLiteral>(data)) return formStringLiteral;
    if (is<Identifier>(data)) return new SyntaxForm(data.role.label);
    if (is<Binary>(data)) return new SyntaxForm(data.operator.label);
    if (is<Unary>(data)) return new SyntaxForm(data.operator.label);
    if (is<Call>(data)) return formCall;
    if (is<Member>(data)) return formMember;
    if (is<Index>(data)) return formIndex;
    if (is<Arrow>(data)) return formArrow;
    if (is<Conditional>(data)) return formConditional;
    if (is<Construct>(data)) return formConstruct;
    if (is<Parameter>(data)) return new SyntaxForm(data.role.label);
    if (is<TypeApplication>(data)) return formTypeApplication;
    if (is<TypeSequence>(data)) return new SyntaxForm(data.role.label);
    if (is<FunctionType>(data)) return formFunctionType;
    if (is<UnionType>(data)) return formUnionType;
    if (is<TypeParameter>(data)) return formTypeParameter;
    if (is<GroupedType>(data)) return formGroupedType;
    if (is<NegativeArgument>(data)) return formNegativeArgument;
    if (is<Block>(data)) return formBlock;
    if (is<Branch>(data)) return formIf;
    if (is<Return>(data)) return formReturn;
    if (is<Evaluation>(data)) return new SyntaxForm(data.role.label);
    if (is<Local>(data)) return new SyntaxForm(data.role.label);
    if (is<Uninitialized>(data)) return formUninitializedLet;
    if (is<Assignment>(data)) return new SyntaxForm(data.operator.label);
    if (is<ForLoop>(data)) return formFor;
    if (is<WhileLoop>(data)) return formWhile;
    if (is<Protected>(data)) return formTry;
    if (is<Handler>(data)) return formCatch;
    if (is<Finalizer>(data)) return formFinally;
    if (is<Routine>(data)) return new SyntaxForm(data.modifiers.role.label);
    if (is<Contract>(data)) return new SyntaxForm(data.role.label);
    if (is<ModuleConstant>(data)) return formModuleConstant;
    if (is<TypeAlias>(data)) return formTypeAlias;
    if (is<Field>(data)) return formField;
    if (is<Constructor>(data)) return formConstructor;
    if (is<OperatorKey>(data)) return formOperatorKey;
    if (is<ModuleList>(data)) return new SyntaxForm(data.role.label);
    if (is<Link>(data)) return new SyntaxForm(data.role.label);
    return decoratorForm(data);
}

function decoratorForm(_decorator: Decorator): SyntaxForm { return formDecorator; }

export function permitsSuspension(modifier: FunctionModifier, form: SyntaxForm): boolean {
    return modifier.generator ? form.same(formYield) : form.same(formAwait);
}

export function numericOperator(kind: SyntaxForm): NumericOperator | null {
    if (kind.same(formUnaryPlus)) return opPositive;
    if (kind.same(formUnaryMinus)) return opNegate;
    if (kind.same(formComplement)) return opComplement;
    if (kind.same(formAdd)) return opAdd;
    if (kind.same(formSubtract)) return opSubtract;
    if (kind.same(formMultiply)) return opMultiply;
    if (kind.same(formDivide)) return opDivide;
    if (kind.same(formRemainder)) return opRemainder;
    if (kind.same(formBitAnd)) return opBitAnd;
    if (kind.same(formBitOr)) return opBitOr;
    if (kind.same(formBitXor)) return opBitXor;
    if (kind.same(formShiftLeft)) return opShiftLeft;
    if (kind.same(formShiftRight)) return opShiftRight;
    if (kind.same(formLess)) return opLess;
    if (kind.same(formLessEqual)) return opLessEqual;
    if (kind.same(formGreater)) return opGreater;
    if (kind.same(formGreaterEqual)) return opGreaterEqual;
    return null;
}

function resolve(parent: NodeId, child: Child | null): NodeId | null {
    return child === null ? null : child.of(parent);
}

export function legacyKind(syntax: Syntax, node: NodeId): SyntaxForm { return formOf(syntax.production(node)); }

export function legacyLiteralOnly(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    if (is<Binary>(data)) return data.literalOnly;
    if (is<Unary>(data)) return data.literalOnly;
    const form = legacyKind(syntax, node);
    return form.same(formIntegerLiteral) || form.same(formFloatLiteral);
}

export function legacyStaticLiteral(syntax: Syntax, site: NodeId): boolean {
    const form = legacyKind(syntax, site);
    return form.same(formIntegerArgument) || form.same(formNegativeArgument) || form.same(formTrueArgument) || form.same(formFalseArgument);
}

export function legacyTypeArguments(syntax: Syntax, call: NodeId): NodeId | null {
    const data = syntax.production(call);
    return is<Call>(data) ? resolve(call, data.typeArguments) : null;
}

export function legacyFirstArgument(syntax: Syntax, call: NodeId): uint32 {
    const data = syntax.production(call);
    if (is<Call>(data)) return data.inputs.first;
    if (is<Construct>(data)) return data.inputs.first;
    return 0;
}

export function legacyArgumentCount(syntax: Syntax, call: NodeId): uint32 { return syntax.childCount(call) - legacyFirstArgument(syntax, call); }
export function legacyArgument(syntax: Syntax, call: NodeId, slot: uint32): NodeId { return syntax.child(call, legacyFirstArgument(syntax, call) + slot); }

export function legacyUngroup(syntax: Syntax, site: NodeId): NodeId {
    let node = site;
    while (legacyKind(syntax, node).same(formGroupedExpression)) node = syntax.child(node, 0);
    return node;
}

export function legacyLocalType(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (is<Local>(data)) return resolve(node, data.annotation);
    if (is<Uninitialized>(data)) return data.annotation.of(node);
    if (is<Parameter>(data)) return resolve(node, data.annotation);
    if (is<ModuleConstant>(data)) return resolve(node, data.annotation);
    throw new Error("Expected local binding");
}

export function legacyConstantValue(syntax: Syntax, definition: NodeId): NodeId {
    const data = syntax.production(definition);
    if (!is<ModuleConstant>(data)) throw new Error("Not a module constant");
    return data.value.of(definition);
}

export function legacyLoopBody(syntax: Syntax, loop: NodeId): NodeId {
    const data = syntax.production(loop);
    if (is<WhileLoop>(data)) return data.body.of(loop);
    if (is<ForLoop>(data)) return data.body.of(loop);
    throw new Error("Expected loop");
}

export function legacyLoopInitializer(syntax: Syntax, loop: NodeId): NodeId | null {
    const data = syntax.production(loop);
    return is<ForLoop>(data) ? resolve(loop, data.initializer) : null;
}

export function legacyLoopTest(syntax: Syntax, loop: NodeId): NodeId | null {
    const data = syntax.production(loop);
    if (is<WhileLoop>(data)) return data.test.of(loop);
    return is<ForLoop>(data) ? resolve(loop, data.test) : null;
}

export function legacyLoopStep(syntax: Syntax, loop: NodeId): NodeId | null {
    const data = syntax.production(loop);
    return is<ForLoop>(data) ? resolve(loop, data.update) : null;
}

export function legacyDecorator(syntax: Syntax, definition: NodeId): NodeId | null {
    const form = legacyKind(syntax, definition);
    if (!form.same(formClass) && !form.same(formMethod)) return null;
    const first = syntax.child(definition, 0);
    return legacyKind(syntax, first).same(formDecorator) ? first : null;
}

export function legacyNamePosition(syntax: Syntax, definition: NodeId): uint32 {
    const first = legacyKind(syntax, syntax.child(definition, 0));
    if (first.same(formDecorator)) {
        const next = legacyKind(syntax, syntax.child(definition, 1));
        return next.same(formPrivate) || next.same(formPublic) ? 2 : 1;
    }
    if (first.same(formPrivate) || first.same(formPublic)) {
        const next = legacyKind(syntax, syntax.child(definition, 1));
        return next.same(formReadonly) || next.same(formStatic) ? 2 : 1;
    }
    return first.same(formStatic) || first.same(formReadonly) ? 1 : 0;
}

export function legacyOperatorKey(syntax: Syntax, definition: NodeId): NodeId | null {
    if (!legacyKind(syntax, definition).same(formStaticMethod)) return null;
    const key = syntax.child(definition, legacyNamePosition(syntax, definition));
    return legacyKind(syntax, key).same(formOperatorKey) ? key : null;
}

export function legacyDefinitionName(syntax: Syntax, definition: NodeId): NodeId {
    const site = syntax.child(definition, legacyNamePosition(syntax, definition));
    return legacyKind(syntax, site).same(formOperatorKey) ? syntax.child(site, 1) : site;
}

export function legacyRestricted(syntax: Syntax, definition: NodeId): boolean {
    return legacyKind(syntax, syntax.child(definition, legacyDecorator(syntax, definition) === null ? 0 : 1)).same(formPrivate);
}

export function legacyReadonlyField(syntax: Syntax, field: NodeId): boolean {
    const data = syntax.production(field);
    if (!is<Field>(data)) throw new Error("Expected a field");
    return data.frozen;
}

export function legacyFieldType(syntax: Syntax, field: NodeId): NodeId {
    const data = syntax.production(field);
    if (!is<Field>(data)) throw new Error("Expected a field");
    return data.annotation.of(field);
}

export function legacyTypeParameters(syntax: Syntax, definition: NodeId): NodeId | null {
    const data = syntax.production(definition);
    if (is<Contract>(data)) return resolve(definition, data.header.parameters);
    if (is<Routine>(data)) return resolve(definition, data.parameters.typeParameters);
    if (is<TypeAlias>(data)) return resolve(definition, data.parameters);
    return null;
}

export function legacyImplementations(syntax: Syntax, definition: NodeId): NodeId | null {
    const data = syntax.production(definition);
    return is<Contract>(data) ? resolve(definition, data.header.implementations) : null;
}

export function legacyConstraintHead(syntax: Syntax, constraint: NodeId): NodeId {
    const head = legacyKind(syntax, constraint).same(formTypeApplication) ? syntax.child(constraint, 0) : constraint;
    if (!legacyKind(syntax, head).same(formTypeHead)) throw new Error("Expected a constraint");
    return head;
}

export function legacyTypeParameterCount(syntax: Syntax, definition: NodeId): uint32 {
    const list = legacyTypeParameters(syntax, definition);
    return list === null ? 0 : syntax.childCount(list);
}

export function legacyAliasTarget(syntax: Syntax, definition: NodeId): NodeId {
    const data = syntax.production(definition);
    if (!is<TypeAlias>(data)) throw new Error("Expected alias");
    return data.target.of(definition);
}

export function legacyIsTemplate(syntax: Syntax, position: uint32): boolean {
    const definition = syntax.definition(position);
    if (legacyTypeParameterCount(syntax, definition) !== 0) return true;
    const parent = syntax.containingDeclaration(position);
    if (parent === null) return false;
    return !legacyKind(syntax, definition).same(formStaticMethod) && legacyTypeParameterCount(syntax, syntax.definition(parent)) !== 0;
}

export function legacyReceiver(syntax: Syntax, definition: NodeId): NodeId | null {
    const data = syntax.production(definition);
    return is<Routine>(data) ? resolve(definition, data.parameters.receiver) : null;
}

export function legacyArrowBody(syntax: Syntax, node: NodeId): NodeId {
    const data = syntax.production(node);
    if (!is<Arrow>(data)) throw new Error("Expected arrow");
    return data.body.of(node);
}

export function legacyArrowResult(syntax: Syntax, node: NodeId): NodeId | null {
    const data = syntax.production(node);
    if (!is<Arrow>(data)) throw new Error("Expected arrow");
    return resolve(node, data.annotation);
}

function legacyInputs(syntax: Syntax, definition: NodeId): Siblings {
    const data = syntax.production(definition);
    if (is<Arrow>(data)) return data.parameters;
    if (is<Routine>(data)) return data.parameters.inputs;
    if (is<Constructor>(data)) return data.parameters;
    if (is<FunctionType>(data)) return data.parameters;
    throw new Error("Expected callable");
}

export function legacyParameterCount(syntax: Syntax, definition: NodeId): uint32 { return legacyInputs(syntax, definition).count; }

export function legacyParameter(syntax: Syntax, definition: NodeId, position: uint32): NodeId {
    const inputs = legacyInputs(syntax, definition);
    if (!isUint32(position) || position >= inputs.count) invalidRange("Invalid parameter");
    return syntax.child(definition, inputs.first + position);
}

export function legacyResult(syntax: Syntax, definition: NodeId): NodeId {
    const data = syntax.production(definition);
    if (is<Routine>(data)) return data.result.of(definition);
    if (is<FunctionType>(data)) return data.result.of(definition);
    throw new Error("Expected declared result");
}

export function legacyBody(syntax: Syntax, definition: NodeId): NodeId {
    const data = syntax.production(definition);
    if (is<Constructor>(data)) return data.body.of(definition);
    if (is<Routine>(data) && data.body !== null) return data.body.of(definition);
    throw new Error("Expected function");
}

export function legacyTryBody(syntax: Syntax, site: NodeId): NodeId {
    const data = syntax.production(site);
    if (!is<Protected>(data)) throw new Error("Expected protected statement");
    return data.body.of(site);
}

export function legacyCatchClause(syntax: Syntax, site: NodeId): NodeId | null {
    const data = syntax.production(site);
    if (!is<Protected>(data)) throw new Error("Expected protected statement");
    return resolve(site, data.handler);
}

export function legacyCatchBody(syntax: Syntax, site: NodeId): NodeId | null {
    const clause = legacyCatchClause(syntax, site);
    if (clause === null) return null;
    const data = syntax.production(clause);
    if (!is<Handler>(data)) throw new Error("Expected catch");
    return data.body.of(clause);
}

export function legacyCatchParameter(syntax: Syntax, site: NodeId): NodeId | null {
    const clause = legacyCatchClause(syntax, site);
    if (clause === null) return null;
    const data = syntax.production(clause);
    if (!is<Handler>(data)) throw new Error("Expected catch");
    return resolve(clause, data.parameter);
}

export function legacyFinallyBody(syntax: Syntax, site: NodeId): NodeId | null {
    const data = syntax.production(site);
    if (!is<Protected>(data)) throw new Error("Expected protected statement");
    const clause = resolve(site, data.finalizer);
    return clause === null ? null : syntax.child(clause, 0);
}

export function legacyFunctionModifier(syntax: Syntax, definition: NodeId): FunctionModifier | null {
    const data = syntax.production(definition);
    return is<Routine>(data) ? data.modifiers.suspension : null;
}

export function legacyIsGenerator(syntax: Syntax, definition: NodeId): boolean {
    const modifier = legacyFunctionModifier(syntax, definition);
    return modifier !== null && modifier.generator;
}

export function legacyIsAsync(syntax: Syntax, definition: NodeId): boolean {
    const modifier = legacyFunctionModifier(syntax, definition);
    return modifier !== null && !modifier.generator;
}

export function legacyIsExported(syntax: Syntax, node: NodeId): boolean {
    const data = syntax.production(node);
    if (is<Routine>(data)) return data.modifiers.exported;
    if (is<ModuleConstant>(data)) return data.exported;
    if (is<Contract>(data)) return data.exported;
    if (is<TypeAlias>(data)) return data.exported;
    if (is<Field>(data) || is<Constructor>(data)) return false;
    throw new Error("Expected declaration");
}

export function legacyStringValue(syntax: Syntax, node: NodeId): string {
    const file = syntax.fileOf(node);
    return file.parsed.rows.text(node.position - file.start);
}

export function legacyNameId(syntax: Syntax, node: NodeId): NameId {
    const data = syntax.production(node);
    if (!is<Identifier>(data)) throw new Error("Expected name");
    return new Id<string>(syntax.fileOf(node).nameBase + data.name.position);
}

export function legacySpelling(syntax: Syntax, node: NodeId): string {
    const file = syntax.fileOf(node);
    return file.parsed.rows.words.key(legacyNameId(syntax, node).position - file.nameBase);
}
