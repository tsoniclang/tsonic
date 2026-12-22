import { is, type ImplicitlyCopyable } from "../platform/core.js";
import type { NameId } from "./node.js";
import { Arrow, Binary, Call, Conditional, Construct, Index, Member, Unary, type Expression } from "./expression.js";
import { Assignment, Block, Branch, Evaluation, Finalizer, ForLoop, Handler, Local, Protected, Return,
    Uninitialized, WhileLoop, type Statement } from "./statement.js";
import { FunctionType, GroupedType, NegativeArgument, TypeApplication, TypeParameter, TypeSequence, UnionType,
    type TypeSyntax } from "./type-syntax.js";
import { Constructor, Contract, Decorator, Field, Link, ModuleConstant, ModuleList, OperatorKey, Parameter, Routine,
    TypeAlias, type Declaration } from "./declaration.js";
import { type SyntaxForm, formArrow, formBlock, formCall, formCatch, formConditional, formConstruct,
    formConstructor, formDecorator, formField, formFinally, formFor, formFunctionType, formGroupedType, formIf,
    formIndex, formMember, formModuleConstant, formNegativeArgument, formOperatorKey, formReturn, formTry,
    formTypeAlias, formTypeApplication, formTypeParameter, formUninitializedLet, formUnionType, formWhile } from "./forms.js";

export class Identifier implements ImplicitlyCopyable {
    readonly role: SyntaxForm;
    readonly name: NameId;

    constructor(role: SyntaxForm, name: NameId) {
        this.role = role;
        this.name = name;
    }
}

export class Quoted implements ImplicitlyCopyable {
    readonly role: SyntaxForm;
    readonly text: string;

    constructor(role: SyntaxForm, text: string) {
        this.role = role;
        this.text = text;
    }
}

// A keyword or a literal without decoded data needs only its source form and span.
export type Production = SyntaxForm | Identifier | Quoted | Expression | Statement | TypeSyntax | Declaration;

export function formOf(data: Production): SyntaxForm {
    if (is<SyntaxForm>(data)) return data;
    if (is<Identifier>(data)) return data.role;
    if (is<Quoted>(data)) return data.role;
    if (is<Binary>(data)) return data.operator;
    if (is<Unary>(data)) return data.operator;
    if (is<Call>(data)) return formCall;
    if (is<Member>(data)) return formMember;
    if (is<Index>(data)) return formIndex;
    if (is<Arrow>(data)) return formArrow;
    if (is<Conditional>(data)) return formConditional;
    if (is<Construct>(data)) return formConstruct;
    if (is<Parameter>(data)) return data.form;
    if (is<TypeApplication>(data)) return formTypeApplication;
    if (is<TypeSequence>(data)) return data.form;
    if (is<FunctionType>(data)) return formFunctionType;
    if (is<UnionType>(data)) return formUnionType;
    if (is<TypeParameter>(data)) return formTypeParameter;
    if (is<GroupedType>(data)) return formGroupedType;
    if (is<NegativeArgument>(data)) return formNegativeArgument;
    if (is<Block>(data)) return formBlock;
    if (is<Branch>(data)) return formIf;
    if (is<Return>(data)) return formReturn;
    if (is<Evaluation>(data)) return data.form;
    if (is<Local>(data)) return data.form;
    if (is<Uninitialized>(data)) return formUninitializedLet;
    if (is<Assignment>(data)) return data.operator;
    if (is<ForLoop>(data)) return formFor;
    if (is<WhileLoop>(data)) return formWhile;
    if (is<Protected>(data)) return formTry;
    if (is<Handler>(data)) return formCatch;
    if (is<Finalizer>(data)) return formFinally;
    if (is<Routine>(data)) return data.modifiers.form;
    if (is<Contract>(data)) return data.form;
    if (is<ModuleConstant>(data)) return formModuleConstant;
    if (is<TypeAlias>(data)) return formTypeAlias;
    if (is<Field>(data)) return formField;
    if (is<Constructor>(data)) return formConstructor;
    if (is<OperatorKey>(data)) return formOperatorKey;
    if (is<ModuleList>(data)) return data.form;
    if (is<Link>(data)) return data.form;
    return decoratorForm(data);
}

function decoratorForm(_decorator: Decorator): SyntaxForm { return formDecorator; }
