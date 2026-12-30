import { Primitive, StaticAtom, Modifier, Literal, LoopExit, CaseLabel } from "../syntax/tokens/leaves.js";
import { SlashLiteral } from "../syntax/nodes/pattern.js";
import { Parts, Part, RestPart, GapPart, PartName } from "../syntax/nodes/parts.js";
import {
    TypeApplication,
    ArrayType,
    FunctionType,
    IntersectionType,
    Entry,
    ConditionalType,
    Inferred,
    UnionType,
    GroupedType,
    TypeSequence,
    TypeParameter,
    NegativeArgument,
} from "../syntax/nodes/type-syntax.js";
import {
    Routine,
    Contract,
    TypeAlias,
    ModuleConstant,
    ComputedFunction,
    Constructor,
    Field,
    Parameter,
    ModuleList,
    Link,
    OperatorKey,
    Decorator,
} from "../syntax/nodes/declaration.js";
import {
    Block,
    Branch,
    WhileLoop,
    DoLoop,
    ForLoop,
    ForEach,
    Protected,
    Handler,
    Finalizer,
    Return,
    Evaluation,
    Assignment,
    Local,
    Uninitialized,
    CaseTest,
    Clause,
    Switch,
} from "../syntax/nodes/statement.js";
import {
    Unary,
    Binary,
    Conditional,
    Member,
    Index,
    Call,
    Construct,
    ArrayLiteral,
    Spread,
    RecordLiteral,
    FieldValue,
    Template,
    Arrow,
} from "../syntax/nodes/expression.js";
import { Identifier, TextLiteral, ModulePath, Module } from "../syntax/nodes/production.js";
import type { Syntax } from "../syntax/tree/tree.js";
import type { NodeId } from "../syntax/nodes/node.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";

export class EdgeRow {
    readonly role: string;
    readonly ordinal: uint32;
    readonly node: uint32;

    constructor(role: string, ordinal: uint32, node: uint32) {
        this.role = role;
        this.ordinal = ordinal;
        this.node = node;
    }
}

export class Grammar {
    readonly production: string;
    value: string | null;
    flags: List<string>;
    children: List<EdgeRow>;

    constructor(production: string) {
        this.production = production;
        this.value = null;
        this.flags = createList<string>();
        this.children = createList<EdgeRow>();
    }
}

import type { Production } from "../syntax/nodes/production.js";
import type { Siblings } from "../syntax/nodes/children.js";

function many(row: mut<Grammar>, syntax: Syntax, node: NodeId, role: string, group: Siblings): void {
    for (let i: uint32 = 0; i < group.count; i += 1) {
        const child = syntax.child(node, group.first + i);
        appendRow(row.children, new EdgeRow(role, i, child.position));
    }
}

function identifierFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Identifier>(data)) {
        let row = new Grammar("Identifier");
        appendRow(row.flags, data.role.label);
        return move(row);
    }
    if (is<TextLiteral>(data)) {
        let row = new Grammar("TextLiteral");
        row.value = data.text;
        return move(row);
    }
    if (is<ModulePath>(data)) {
        let row = new Grammar("ModulePath");
        row.value = data.text;
        return move(row);
    }
    if (is<Module>(data)) {
        let row = new Grammar("Module");
        many(row, syntax, node, "items", data.items);
        return move(row);
    }
    return null;
}

function unaryFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Unary>(data)) {
        let row = new Grammar("Unary");
        appendRow(row.flags, data.operator.label);
        appendRow(row.children, new EdgeRow("operand", 0, data.operand.of(node).position));
        if (data.literalOnly) {
            appendRow(row.flags, "literalOnly");
        }
        return move(row);
    }
    if (is<Binary>(data)) {
        let row = new Grammar("Binary");
        appendRow(row.flags, data.operator.label);
        appendRow(row.children, new EdgeRow("left", 0, data.left.of(node).position));
        appendRow(row.children, new EdgeRow("right", 0, data.right.of(node).position));
        if (data.literalOnly) {
            appendRow(row.flags, "literalOnly");
        }
        return move(row);
    }
    if (is<Conditional>(data)) {
        let row = new Grammar("Conditional");
        appendRow(row.children, new EdgeRow("test", 0, data.test.of(node).position));
        appendRow(row.children, new EdgeRow("consequent", 0, data.consequent.of(node).position));
        appendRow(row.children, new EdgeRow("alternative", 0, data.alternative.of(node).position));
        return move(row);
    }
    if (is<Member>(data)) {
        let row = new Grammar("Member");
        appendRow(row.children, new EdgeRow("receiver", 0, data.receiver.of(node).position));
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        return move(row);
    }
    if (is<Index>(data)) {
        let row = new Grammar("Index");
        appendRow(row.children, new EdgeRow("receiver", 0, data.receiver.of(node).position));
        appendRow(row.children, new EdgeRow("index", 0, data.index.of(node).position));
        return move(row);
    }
    if (is<Call>(data)) {
        let row = new Grammar("Call");
        appendRow(row.children, new EdgeRow("callee", 0, data.callee.of(node).position));
        const typeArguments = data.typeArguments;
        if (typeArguments !== null) {
            appendRow(row.children, new EdgeRow("typeArguments", 0, typeArguments.of(node).position));
        }
        many(row, syntax, node, "inputs", data.inputs);
        return move(row);
    }
    if (is<Construct>(data)) {
        let row = new Grammar("Construct");
        appendRow(row.children, new EdgeRow("target", 0, data.target.of(node).position));
        many(row, syntax, node, "inputs", data.inputs);
        return move(row);
    }
    if (is<ArrayLiteral>(data)) {
        let row = new Grammar("ArrayLiteral");
        many(row, syntax, node, "elements", data.elements);
        return move(row);
    }
    return null;
}

function spreadFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Spread>(data)) {
        let row = new Grammar("Spread");
        appendRow(row.children, new EdgeRow("operand", 0, data.operand.of(node).position));
        return move(row);
    }
    if (is<RecordLiteral>(data)) {
        let row = new Grammar("RecordLiteral");
        many(row, syntax, node, "fields", data.fields);
        return move(row);
    }
    if (is<FieldValue>(data)) {
        let row = new Grammar("FieldValue");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        appendRow(row.children, new EdgeRow("value", 0, data.value.of(node).position));
        return move(row);
    }
    if (is<Template>(data)) {
        let row = new Grammar("Template");
        many(row, syntax, node, "parts", data.parts);
        return move(row);
    }
    if (is<Arrow>(data)) {
        let row = new Grammar("Arrow");
        many(row, syntax, node, "parameters", data.parameters);
        const annotation = data.annotation;
        if (annotation !== null) {
            appendRow(row.children, new EdgeRow("annotation", 0, annotation.of(node).position));
        }
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        const suspension = data.suspension;
        if (suspension !== null) {
            if (suspension.word !== null) {
                appendRow(row.flags, "async");
            }
            if (suspension.star !== null) {
                appendRow(row.flags, "generator");
            }
        }
        return move(row);
    }
    return null;
}

function blockFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Block>(data)) {
        let row = new Grammar("Block");
        many(row, syntax, node, "statements", data.statements);
        return move(row);
    }
    if (is<Branch>(data)) {
        let row = new Grammar("Branch");
        appendRow(row.children, new EdgeRow("test", 0, data.test.of(node).position));
        appendRow(row.children, new EdgeRow("consequent", 0, data.consequent.of(node).position));
        const alternative = data.alternative;
        if (alternative !== null) {
            appendRow(row.children, new EdgeRow("alternative", 0, alternative.of(node).position));
        }
        return move(row);
    }
    if (is<WhileLoop>(data)) {
        let row = new Grammar("WhileLoop");
        appendRow(row.children, new EdgeRow("test", 0, data.test.of(node).position));
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    if (is<DoLoop>(data)) {
        let row = new Grammar("DoLoop");
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        appendRow(row.children, new EdgeRow("test", 0, data.test.of(node).position));
        return move(row);
    }
    if (is<ForLoop>(data)) {
        let row = new Grammar("ForLoop");
        const initializer = data.initializer;
        if (initializer !== null) {
            appendRow(row.children, new EdgeRow("initializer", 0, initializer.of(node).position));
        }
        const test = data.test;
        if (test !== null) {
            appendRow(row.children, new EdgeRow("test", 0, test.of(node).position));
        }
        const update = data.update;
        if (update !== null) {
            appendRow(row.children, new EdgeRow("update", 0, update.of(node).position));
        }
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    if (is<ForEach>(data)) {
        let row = new Grammar("ForEach");
        appendRow(row.children, new EdgeRow("item", 0, data.item.of(node).position));
        appendRow(row.children, new EdgeRow("source", 0, data.source.of(node).position));
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        if (data.waits) {
            appendRow(row.flags, "waits");
        }
        return move(row);
    }
    if (is<Protected>(data)) {
        let row = new Grammar("Protected");
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        const handler = data.handler;
        if (handler !== null) {
            appendRow(row.children, new EdgeRow("handler", 0, handler.of(node).position));
        }
        const finalizer = data.finalizer;
        if (finalizer !== null) {
            appendRow(row.children, new EdgeRow("finalizer", 0, finalizer.of(node).position));
        }
        return move(row);
    }
    if (is<Handler>(data)) {
        let row = new Grammar("Handler");
        const parameter = data.parameter;
        if (parameter !== null) {
            appendRow(row.children, new EdgeRow("parameter", 0, parameter.of(node).position));
        }
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    return null;
}

function finalizerFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Finalizer>(data)) {
        let row = new Grammar("Finalizer");
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    if (is<Return>(data)) {
        let row = new Grammar("Return");
        const value = data.value;
        if (value !== null) {
            appendRow(row.children, new EdgeRow("value", 0, value.of(node).position));
        }
        return move(row);
    }
    if (is<Evaluation>(data)) {
        let row = new Grammar("Evaluation");
        appendRow(row.flags, data.role.label);
        appendRow(row.children, new EdgeRow("expression", 0, data.expression.of(node).position));
        return move(row);
    }
    if (is<Assignment>(data)) {
        let row = new Grammar("Assignment");
        appendRow(row.flags, data.operator.label);
        appendRow(row.children, new EdgeRow("target", 0, data.target.of(node).position));
        appendRow(row.children, new EdgeRow("value", 0, data.value.of(node).position));
        return move(row);
    }
    if (is<Local>(data)) {
        let row = new Grammar("Local");
        appendRow(row.flags, data.role.label);
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const annotation = data.annotation;
        if (annotation !== null) {
            appendRow(row.children, new EdgeRow("annotation", 0, annotation.of(node).position));
        }
        appendRow(row.children, new EdgeRow("value", 0, data.value.of(node).position));
        return move(row);
    }
    if (is<Uninitialized>(data)) {
        let row = new Grammar("Uninitialized");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        appendRow(row.children, new EdgeRow("annotation", 0, data.annotation.of(node).position));
        return move(row);
    }
    if (is<CaseTest>(data)) {
        let row = new Grammar("CaseTest");
        if (data.shape) {
            appendRow(row.flags, "shape");
        }
        appendRow(row.children, new EdgeRow("type", 0, data.type.of(node).position));
        return move(row);
    }
    if (is<Clause>(data)) {
        let row = new Grammar("Clause");
        many(row, syntax, node, "labels", data.labels);
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    return null;
}

function switchFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Switch>(data)) {
        let row = new Grammar("Switch");
        appendRow(row.children, new EdgeRow("value", 0, data.value.of(node).position));
        many(row, syntax, node, "clauses", data.clauses);
        return move(row);
    }
    return null;
}

function routineFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Routine>(data)) {
        let row = new Grammar("Routine");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const typeParameters = data.parameters.typeParameters;
        if (typeParameters !== null) {
            appendRow(row.children, new EdgeRow("parameters.typeParameters", 0, typeParameters.of(node).position));
        }
        const receiver = data.parameters.receiver;
        if (receiver !== null) {
            appendRow(row.children, new EdgeRow("parameters.receiver", 0, receiver.of(node).position));
        }
        many(row, syntax, node, "parameters.inputs", data.parameters.inputs);
        const result = data.result;
        if (result !== null) {
            appendRow(row.children, new EdgeRow("result", 0, result.of(node).position));
        }
        const body = data.body;
        if (body !== null) {
            appendRow(row.children, new EdgeRow("body", 0, body.of(node).position));
        }
        appendRow(row.flags, data.modifiers.role.label);
        const decorator = data.modifiers.decorator;
        if (decorator !== null) {
            appendRow(row.children, new EdgeRow("modifiers.decorator", 0, decorator.of(node).position));
        }
        if (data.modifiers.restricted) {
            appendRow(row.flags, "modifiers.restricted");
        }
        const suspension = data.modifiers.suspension;
        if (suspension !== null) {
            if (suspension.word !== null) {
                appendRow(row.flags, "async");
            }
            if (suspension.star !== null) {
                appendRow(row.flags, "generator");
            }
        }
        if (data.modifiers.exported) {
            appendRow(row.flags, "modifiers.exported");
        }
        return move(row);
    }
    if (is<Contract>(data)) {
        let row = new Grammar("Contract");
        appendRow(row.flags, data.role.label);
        const decorator = data.header.decorator;
        if (decorator !== null) {
            appendRow(row.children, new EdgeRow("header.decorator", 0, decorator.of(node).position));
        }
        appendRow(row.children, new EdgeRow("header.name", 0, data.header.name.of(node).position));
        const parameters = data.header.parameters;
        if (parameters !== null) {
            appendRow(row.children, new EdgeRow("header.parameters", 0, parameters.of(node).position));
        }
        const implementations = data.header.implementations;
        if (implementations !== null) {
            appendRow(row.children, new EdgeRow("header.implementations", 0, implementations.of(node).position));
        }
        many(row, syntax, node, "members", data.members);
        if (data.exported) {
            appendRow(row.flags, "exported");
        }
        if (data.hiddenStorage) {
            appendRow(row.flags, "hiddenStorage");
        }
        return move(row);
    }
    if (is<TypeAlias>(data)) {
        let row = new Grammar("TypeAlias");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const parameters = data.parameters;
        if (parameters !== null) {
            appendRow(row.children, new EdgeRow("parameters", 0, parameters.of(node).position));
        }
        appendRow(row.children, new EdgeRow("target", 0, data.target.of(node).position));
        if (data.exported) {
            appendRow(row.flags, "exported");
        }
        return move(row);
    }
    if (is<ModuleConstant>(data)) {
        let row = new Grammar("ModuleConstant");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const annotation = data.annotation;
        if (annotation !== null) {
            appendRow(row.children, new EdgeRow("annotation", 0, annotation.of(node).position));
        }
        appendRow(row.children, new EdgeRow("value", 0, data.value.of(node).position));
        if (data.exported) {
            appendRow(row.flags, "exported");
        }
        if (data.restricted) {
            appendRow(row.flags, "restricted");
        }
        return move(row);
    }
    return null;
}

function memberFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<ComputedFunction>(data)) {
        let row = new Grammar("ComputedFunction");
        const names = data.names;
        if (names !== null) {
            appendRow(row.children, new EdgeRow("names", 0, names.of(node).position));
        }
        many(row, syntax, node, "parameters", data.parameters);
        const annotation = data.annotation;
        if (annotation !== null) {
            appendRow(row.children, new EdgeRow("annotation", 0, annotation.of(node).position));
        }
        appendRow(row.children, new EdgeRow("body", 0, data.body.of(node).position));
        return move(row);
    }
    if (is<Constructor>(data)) {
        let row = new Grammar("Constructor");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        many(row, syntax, node, "parameters", data.parameters);
        const body = data.body;
        if (body !== null) {
            appendRow(row.children, new EdgeRow("body", 0, body.of(node).position));
        }
        if (data.restricted) {
            appendRow(row.flags, "restricted");
        }
        return move(row);
    }
    if (is<Field>(data)) {
        let row = new Grammar("Field");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        appendRow(row.children, new EdgeRow("annotation", 0, data.annotation.of(node).position));
        if (data.restricted) {
            appendRow(row.flags, "restricted");
        }
        if (data.frozen) {
            appendRow(row.flags, "frozen");
        }
        return move(row);
    }
    if (is<Parameter>(data)) {
        let row = new Grammar("Parameter");
        appendRow(row.flags, data.role.label);
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const annotation = data.annotation;
        if (annotation !== null) {
            appendRow(row.children, new EdgeRow("annotation", 0, annotation.of(node).position));
        }
        return move(row);
    }
    return null;
}

function moduleListFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<ModuleList>(data)) {
        let row = new Grammar("ModuleList");
        appendRow(row.flags, data.role.label);
        many(row, syntax, node, "links", data.links);
        const path = data.path;
        if (path !== null) {
            appendRow(row.children, new EdgeRow("path", 0, path.of(node).position));
        }
        if (data.whole) {
            appendRow(row.flags, "whole");
        }
        return move(row);
    }
    if (is<Link>(data)) {
        let row = new Grammar("Link");
        appendRow(row.flags, data.role.label);
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const alias = data.alias;
        if (alias !== null) {
            appendRow(row.children, new EdgeRow("alias", 0, alias.of(node).position));
        }
        return move(row);
    }
    if (is<OperatorKey>(data)) {
        let row = new Grammar("OperatorKey");
        appendRow(row.children, new EdgeRow("base", 0, data.base.of(node).position));
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        return move(row);
    }
    if (is<Decorator>(data)) {
        let row = new Grammar("Decorator");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        return move(row);
    }
    return null;
}

function typeApplicationFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<TypeApplication>(data)) {
        let row = new Grammar("TypeApplication");
        appendRow(row.children, new EdgeRow("head", 0, data.head.of(node).position));
        many(row, syntax, node, "inputs", data.inputs);
        return move(row);
    }
    if (is<ArrayType>(data)) {
        let row = new Grammar("ArrayType");
        appendRow(row.children, new EdgeRow("element", 0, data.element.of(node).position));
        many(row, syntax, node, "extents", data.extents);
        if (data.construction) {
            appendRow(row.flags, "construction");
        }
        return move(row);
    }
    if (is<FunctionType>(data)) {
        let row = new Grammar("FunctionType");
        many(row, syntax, node, "parameters", data.parameters);
        appendRow(row.children, new EdgeRow("result", 0, data.result.of(node).position));
        return move(row);
    }
    if (is<IntersectionType>(data)) {
        let row = new Grammar("IntersectionType");
        many(row, syntax, node, "members", data.members);
        return move(row);
    }
    if (is<UnionType>(data)) {
        let row = new Grammar("UnionType");
        many(row, syntax, node, "members", data.members);
        return move(row);
    }
    if (is<GroupedType>(data)) {
        let row = new Grammar("GroupedType");
        appendRow(row.children, new EdgeRow("inner", 0, data.inner.of(node).position));
        return move(row);
    }
    if (is<TypeSequence>(data)) {
        let row = new Grammar("TypeSequence");
        appendRow(row.flags, data.role.label);
        many(row, syntax, node, "elements", data.elements);
        return move(row);
    }
    if (is<Entry>(data)) {
        let row = new Grammar("Entry");
        const label = data.label;
        if (label !== null) {
            appendRow(row.children, new EdgeRow("label", 0, label.of(node).position));
        }
        appendRow(row.children, new EdgeRow("domain", 0, data.domain.of(node).position));
        return move(row);
    }
    if (is<ConditionalType>(data)) {
        let row = new Grammar("ConditionalType");
        appendRow(row.children, new EdgeRow("subject", 0, data.subject.of(node).position));
        appendRow(row.children, new EdgeRow("condition", 0, data.condition.of(node).position));
        appendRow(row.children, new EdgeRow("yes", 0, data.yes.of(node).position));
        appendRow(row.children, new EdgeRow("no", 0, data.no.of(node).position));
        return move(row);
    }
    if (is<Inferred>(data)) {
        let row = new Grammar("Inferred");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        const restriction = data.restriction;
        if (restriction !== null) {
            appendRow(row.children, new EdgeRow("restriction", 0, restriction.of(node).position));
        }
        return move(row);
    }
    if (is<TypeParameter>(data)) {
        let row = new Grammar("TypeParameter");
        if (data.output) {
            appendRow(row.flags, "out");
        }
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        many(row, syntax, node, "bounds", data.bounds);
        const defaultType = data.defaultType;
        if (defaultType !== null) {
            appendRow(row.children, new EdgeRow("defaultType", 0, defaultType.of(node).position));
        }
        return move(row);
    }
    return null;
}

function negativeArgumentFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<NegativeArgument>(data)) {
        let row = new Grammar("NegativeArgument");
        appendRow(row.children, new EdgeRow("magnitude", 0, data.magnitude.of(node).position));
        return move(row);
    }
    return null;
}

function partsFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Parts>(data)) {
        let row = new Grammar("Parts");
        if (data.named) {
            appendRow(row.flags, "named");
        }
        many(row, syntax, node, "items", data.items);
        return move(row);
    }
    if (is<Part>(data)) {
        let row = new Grammar("Part");
        const field = data.field;
        if (field !== null) {
            appendRow(row.children, new EdgeRow("field", 0, field.of(node).position));
        }
        appendRow(row.children, new EdgeRow("target", 0, data.target.of(node).position));
        const other = data.other;
        if (other !== null) {
            appendRow(row.children, new EdgeRow("other", 0, other.of(node).position));
        }
        return move(row);
    }
    if (is<RestPart>(data)) {
        let row = new Grammar("RestPart");
        appendRow(row.children, new EdgeRow("target", 0, data.target.of(node).position));
        return move(row);
    }
    if (is<GapPart>(data)) {
        let row = new Grammar("GapPart");
        return move(row);
    }
    if (is<PartName>(data)) {
        let row = new Grammar("PartName");
        appendRow(row.children, new EdgeRow("name", 0, data.name.of(node).position));
        return move(row);
    }
    return null;
}

function slashLiteralFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<SlashLiteral>(data)) {
        let row = new Grammar("SlashLiteral");
        return move(row);
    }
    return null;
}

function primitiveFields(syntax: Syntax, node: NodeId, data: Production): Grammar | null {
    if (is<Primitive>(data)) {
        let row = new Grammar("Primitive");
        appendRow(row.flags, data.label);
        return move(row);
    }
    if (is<StaticAtom>(data)) {
        let row = new Grammar("StaticAtom");
        appendRow(row.flags, data.label);
        return move(row);
    }
    if (is<Modifier>(data)) {
        let row = new Grammar("Modifier");
        appendRow(row.flags, data.label);
        return move(row);
    }
    if (is<Literal>(data)) {
        let row = new Grammar("Literal");
        appendRow(row.flags, data.label);
        return move(row);
    }
    if (is<LoopExit>(data)) {
        let row = new Grammar("LoopExit");
        appendRow(row.flags, data.label);
        if (data.breaking) {
            appendRow(row.flags, "breaking");
        }
        if (data.named) {
            appendRow(row.flags, "named");
        }
        return move(row);
    }
    if (is<CaseLabel>(data)) {
        let row = new Grammar("CaseLabel");
        appendRow(row.flags, data.label);
        return move(row);
    }
    return null;
}

export function describeNode(syntax: Syntax, node: NodeId): Grammar {
    const data = syntax.production(node);
    {
        const row = identifierFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = unaryFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = spreadFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = blockFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = finalizerFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = switchFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = routineFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = memberFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = moduleListFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = typeApplicationFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = negativeArgumentFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = partsFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = slashLiteralFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    {
        const row = primitiveFields(syntax, node, data);
        if (row !== null) {
            return move(row);
        }
    }
    throw new Error("Missing grammar production");
}
