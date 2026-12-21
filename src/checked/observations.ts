import type { ScalarValue } from "../types/value.js";
import type { NumericBits } from "../types/numbers.js";
import type { NamedLink } from "../binding/links.js";
import type { CheckedBody, CheckedContext } from "../check/contexts.js";
import { selectedSignature, type BranchOutcome, type UseKind } from "../check/operations.js";
import { definingModule, type ConversionRule, type CoreDeclaration, type NumericKind, type StandardModule, type TransferCapability } from "../model/core.js";
import type { DeclarationId, EntryId, NodeId, TypeId } from "../model/ids.js";
import type { ArithmeticPolicy, NumericOperator } from "../model/operators.js";
import { isUint32, type uint32 } from "../platform/core.js";
import type { ArgumentAccess, ReceiverAccess, TypeKind, TypeList } from "../types/formation.js";
import type { ProgramData } from "./data.js";
import type { CoreRef, ContextRef, DeclarationRef, EntryRef, ModuleRef, NodeRef, ScopeRef, TypeRef } from "./references.js";

export class CheckedRoot {
    readonly #data: ProgramData;

    constructor(data: ProgramData) {
        this.#data = data;
    }

    kind(): "Application" | "Library" { return this.#data.selected.isLeft() ? "Application" : "Library"; }

    module(): ModuleRef {
        return this.#data.refs.issue("module", this.#data.selected.left().module);
    }

    entry(): EntryRef { return this.#data.refs.issue("entry", this.#data.selected.left().entry.index()); }
    libraryCount(): uint32 { return this.#data.selected.right().count(); }

    libraryModule(position: uint32): ModuleRef {
        return this.#data.refs.issue("module", this.#data.selected.right().at(position));
    }
}

export class CheckedCore {
    readonly #definition: CoreDeclaration;

    constructor(definition: CoreDeclaration) { this.#definition = definition; }

    name(): string { return this.#definition.name; }
    module(): StandardModule { return definingModule(this.#definition); }
    kind(): CoreDeclaration["kind"] { return this.#definition.kind; }
    domain(): NumericKind {
        if (this.#definition.kind !== "Scalar") throw new Error("Not a scalar");
        return this.#definition.domain;
    }
}

export class CheckedLink {
    readonly #data: ProgramData;
    readonly #binding: NamedLink;

    constructor(data: ProgramData, binding: NamedLink) {
        this.#data = data;
        this.#binding = binding;
    }

    standardModule(): StandardModule | null {
        const module = this.#binding.module;
        return module === "Core" || module === "Collections" ? module : null;
    }

    source(): ModuleRef {
        if (this.#binding.module === "Core" || this.#binding.module === "Collections") throw new Error("Not a source module");
        return this.#data.refs.issue("module", this.#binding.module);
    }

    typeCore(): CoreRef | null {
        const binding = this.#binding.type;
        return binding !== null && binding.kind !== "Source" ? this.#data.refs.issue("core", binding.position) : null;
    }

    valueCore(): CoreRef | null {
        const binding = this.#binding.value;
        return binding === null || binding.kind === "Family" || binding.kind === "Constructor" || binding.kind === "Constant" ? null : this.#data.refs.issue("core", binding.position);
    }

    typeDeclaration(): DeclarationRef | null {
        const target = this.#binding.type;
        return target?.kind !== "Source" ? null : this.#data.refs.issue("declaration", target.owner.index());
    }

    valueCount(): uint32 {
        const binding = this.#binding.value;
        return binding?.kind === "Constructor" || binding?.kind === "Constant" ? 1 : binding?.kind === "Family" ? binding.count() : 0;
    }

    valueAt(position: uint32): DeclarationRef {
        const family = this.#binding.value;
        if ((family?.kind === "Constructor" || family?.kind === "Constant") && position === 0) return this.#data.refs.issue("declaration", family.owner.index());
        if (family?.kind !== "Family") throw new RangeError("Not a source family");
        return this.#data.refs.issue("declaration", family.at(position).index());
    }
}

export class CheckedDeclaration {
    readonly #data: ProgramData;
    readonly #id: DeclarationId;

    constructor(data: ProgramData, id: DeclarationId) {
        this.#data = data;
        this.#id = id;
    }

    module(): ModuleRef {
        const definition = this.#data.bindings.definition(this.#id);
        return this.#data.refs.issue("module", this.#data.syntax.fileOf(definition).position);
    }
    definition(): NodeRef { return this.#data.refs.issue("node", this.#data.bindings.definition(this.#id).index()); }
    declaredType(): TypeRef { return this.#data.refs.issue("type", this.#data.headers.declaredType(this.#id).index()); }
    typeParameterCount(): uint32 {
        return this.#data.syntax.typeParameterCount(this.#data.bindings.definition(this.#id));
    }

    typeParameter(position: uint32): NodeRef {
        const list = this.#data.syntax.typeParameters(this.#data.bindings.definition(this.#id));
        if (list === null) throw new RangeError("No type parameters");
        return this.#data.refs.issue("node", this.#data.syntax.child(list, position).index());
    }

    containingDeclaration(): DeclarationRef | null {
        const parent = this.#data.bindings.parent(this.#id);
        return parent === null ? null : this.#data.refs.issue("declaration", parent.index());
    }

    isPrivate(): boolean { return this.#data.syntax.restricted(this.#data.bindings.definition(this.#id)); }

    isReadonlyField(): boolean { return this.#data.syntax.readonlyField(this.#data.bindings.definition(this.#id)); }

    referenceDecorator(): NodeRef | null {
        const site = this.#data.syntax.decorator(this.#data.bindings.definition(this.#id));
        return site === null ? null : this.#data.refs.issue("node", site.index());
    }

    nameNode(): NodeRef { return this.#data.refs.issue("node", this.#data.bindings.nameNode(this.#id).index()); }
    name(): string { return this.#data.syntax.spelling(this.#data.bindings.nameNode(this.#id)); }
    exported(): boolean { return this.#data.bindings.exported(this.#data.syntax, this.#id); }
    resultType(): TypeRef { return this.#data.refs.issue("type", this.#data.headers.resultType(this.#id).index()); }
}

export class CheckedType {
    readonly #data: ProgramData;
    readonly #id: TypeId;

    constructor(data: ProgramData, id: TypeId) {
        this.#data = data;
        this.#id = id;
    }

    kind(): TypeKind { return this.#data.headers.types().kind(this.#id); }

    nominalCapability(): TransferCapability { return this.#data.headers.types().nominalCapability(this.#id); }

    variableCapability(): TransferCapability | null {
        const types = this.#data.headers.types();
        const variable = types.variable(this.#id);
        return types.transferBound(variable.declaration, variable.position);
    }

    staticDomain(): TypeRef | null {
        const domain = this.#data.headers.types().staticDomain(this.#id);
        return domain === null ? null : this.#data.refs.issue("type", domain.index());
    }

    staticBoolean(): boolean {
        const value = this.#data.headers.types().staticValue(this.#id);
        if (value !== true && value !== false) throw new Error("Not a static boolean");
        return value;
    }

    #staticBits(): NumericBits {
        const value = this.#data.headers.types().staticValue(this.#id);
        if (value === true || value === false) throw new Error("Not a static integer");
        return value.bits;
    }

    staticLow(): uint32 { return this.#staticBits().low; }
    staticHigh(): uint32 { return this.#staticBits().high; }

    constructorArity(): uint32 { return this.#data.headers.types().constructorArity(this.#id); }

    constructorDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().constructorInfo(this.#id).declaration;
        return this.#data.refs.issue("declaration", owner.index());
    }

    applicationHead(): TypeRef {
        const head = this.#data.headers.types().applicationHead(this.#id);
        return this.#data.refs.issue("type", head.index());
    }

    selfOwner(): DeclarationRef {
        const owner = this.#data.headers.types().selfOwner(this.#id);
        return this.#data.refs.issue("declaration", owner.index());
    }

    nominalDeclaration(): DeclarationRef {
        const owner = this.#data.headers.types().nominalOwner(this.#id);
        return this.#data.refs.issue("declaration", owner.index());
    }

    typeArgumentCount(): uint32 { return this.#data.headers.types().argumentCount(this.#id); }

    typeArgument(position: uint32): TypeRef {
        const type = this.#data.headers.types().argument(this.#id, position);
        return this.#data.refs.issue("type", type.index());
    }

    variableOwner(): DeclarationRef {
        const variable = this.#data.headers.types().variable(this.#id);
        return this.#data.refs.issue("declaration", variable.declaration.index());
    }

    variablePosition(): uint32 { return this.#data.headers.types().variable(this.#id).position; }

    parameterCount(): uint32 { return this.#data.headers.types().parameterCount(this.#id); }

    parameterAccess(position: uint32): ArgumentAccess {
        return this.#data.headers.types().parameterAccess(this.#id, position);
    }

    parameterType(position: uint32): TypeRef {
        const parameter = this.#data.headers.types().parameterType(this.#id, position);
        return this.#data.refs.issue("type", parameter.index());
    }

    alternativeCount(): uint32 { return this.#data.headers.types().alternativeCount(this.#id); }

    alternative(position: uint32): TypeRef {
        const type = this.#data.headers.types().alternative(this.#id, position);
        return this.#data.refs.issue("type", type.index());
    }

    resultType(): TypeRef {
        const result = this.#data.headers.types().resultType(this.#id);
        return this.#data.refs.issue("type", result.index());
    }
}

export class CheckedEntry {
    readonly #data: ProgramData;
    readonly #id: EntryId;
    readonly #record: CheckedBody;

    constructor(data: ProgramData, id: EntryId) {
        this.#data = data;
        this.#id = id;
        this.#record = data.bodies.entry(id);
    }

    name(): string {
        const name = this.#data.bindings.nameNode(this.#record.declaration());
        return this.#data.syntax.spelling(name);
    }

    declaration(): DeclarationRef { return this.#data.refs.issue("declaration", this.#record.declaration().index()); }
    functionNode(): NodeRef { return this.#data.refs.issue("node", this.#record.functionNode().index()); }
    body(): NodeRef { return this.#data.refs.issue("node", this.#record.body().index()); }
    scope(): ScopeRef { return this.#data.refs.issue("scope", this.#record.scope().index()); }
    context(): ContextRef { return this.#data.refs.issue("context", this.#data.bodies.contextOf(this.#id).index()); }
    callableType(): TypeRef { return this.#data.refs.issue("type", this.#record.callableType().index()); }
    resultType(): TypeRef { return this.#data.refs.issue("type", this.#record.resultType().index()); }

    typeArgumentCount(): uint32 {
        const instance = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id)).instance;
        return instance?.argumentsList()?.count() ?? 0;
    }

    typeArgument(position: uint32): TypeRef {
        const instance = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id)).instance;
        const argumentsList = instance?.argumentsList() ?? null;
        if (argumentsList === null) throw new RangeError("No entry arguments");
        return this.#data.refs.issue("type", argumentsList.at(position).index());
    }

    containingType(): TypeRef | null {
        const declaration = this.#record.declaration();
        const parent = this.#data.bindings.parent(declaration);
        if (parent === null || this.#data.syntax.kind(this.#record.functionNode()) === "StaticMethod") return null;
        const context = this.#data.bodies.context(this.#data.bodies.contextOf(this.#id));
        const receiver = context.instance === null ? this.#data.headers.declaredType(parent) : context.instance.receiver;
        if (receiver === null) throw new Error("Missing instance receiver");
        return this.#data.refs.issue("type", receiver.index());
    }
}

export class CheckedUse {
    readonly #role: UseKind;
    readonly #node: NodeId;
    readonly #context: ContextRef;
    readonly #data: ProgramData;
    readonly #owner: CheckedContext;

    constructor(data: ProgramData, owner: CheckedContext, role: UseKind, node: NodeId, context: ContextRef) {
        this.#data = data;
        this.#owner = owner;
        this.#role = role;
        this.#node = node;
        this.#context = context;
    }

    #type(template: TypeId): TypeRef {
        const instance = this.#owner.instance;
        const actual = instance === null ? template : instance.type(this.#data.headers.types(), template);
        return this.#data.refs.issue("type", actual.index());
    }

    kind(): UseKind { return this.#role; }
    node(): NodeRef { return this.#data.refs.issue("node", this.#node.index()); }
    context(): ContextRef { return this.#context; }

    core(): CoreRef | null {
        if (this.#role === "OperatorKey" || this.#role === "OperatorBase") {
            const group = this.#data.bindings.operatorMethod(this.#owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return this.#data.refs.issue("core", group.table.position);
        }
        if (this.#role === "Decorator" || this.#role === "DecoratorName") {
            const role = this.#data.bindings.referenceRole(this.#owner.declaration);
            if (role === null) throw new Error("Missing decorator");
            return this.#data.refs.issue("core", role);
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const binding = this.#data.bindings.typeBinding(this.#node);
            return binding !== null && binding.kind !== "Source" ? this.#data.refs.issue("core", binding.position) : null;
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "FixedArrayElements" || action?.kind === "FixedArrayZero"
            || action?.kind === "ArrayTarget" || action?.kind === "ArrayName" || action?.kind === "FinFactory"
            || action?.kind === "FinQualifier" || action?.kind === "FinFactoryName") return this.#data.refs.issue("core", action.collection.position);
        if (action?.kind === "FinFrom") return this.#data.refs.issue("core", action.target.collection.position);
        if (action?.kind === "CheckOverflow" || action?.kind === "OverflowTarget") return this.#data.refs.issue("core", action.scope.position);
        if (action?.kind === "ComptimeTarget") return this.#data.refs.issue("core", action.operation.position);
        if (action?.kind === "Comptime" || action?.kind === "TypeTest") return this.#data.refs.issue("core", action.target.operation.position);
        if (action?.kind === "PatternTarget") return this.#data.refs.issue("core", action.operation.position);
        if (action?.kind === "ExplicitCopy" || action?.kind === "ExplicitMove") return this.#data.refs.issue("core", action.target.operation.position);
        if (action?.kind === "CopyTarget" || action?.kind === "MoveTarget") return this.#data.refs.issue("core", action.operation.position);
        if (action?.kind === "Convert") return this.#data.refs.issue("core", action.target.scalar.position);
        if (action?.kind === "ConversionTarget") return this.#data.refs.issue("core", action.scalar.position);
        return null;
    }

    presentType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Coalesce") throw new Error("Not a coalescing expression");
        return this.#type(action.present);
    }

    matchedType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "TypeTest") throw new Error("Not a type test");
        const partition = this.#owner.instance?.partition(this.#node) ?? action.partition;
        return this.#data.refs.issue("type", partition.matched.index());
    }

    remainingType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "TypeTest") throw new Error("Not a type test");
        const partition = this.#owner.instance?.partition(this.#node) ?? action.partition;
        return this.#data.refs.issue("type", partition.remaining.index());
    }

    patternType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        const target = action?.kind === "TypeTest" ? action.target : action;
        if (target?.kind !== "PatternTarget") throw new Error("Not a type test");
        return this.#type(target.pattern);
    }

    operator(): NumericOperator {
        if (this.#role === "OperatorKey") {
            const group = this.#data.bindings.operatorMethod(this.#owner.declaration);
            if (group === null) throw new Error("Missing operator key");
            return group.operator;
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "OperatorCall" || action?.kind === "OperatorUpdate") return action.operator;
        if (action?.kind !== "Arithmetic" && action?.kind !== "Compound") throw new Error("Not arithmetic");
        return action.operator;
    }

    operandDomain(): NumericKind {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Arithmetic" && action?.kind !== "Compound") throw new Error("Not arithmetic");
        return action.domain;
    }

    arithmeticPolicy(): ArithmeticPolicy {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Arithmetic" && action?.kind !== "Compound" && action?.kind !== "Convert") throw new Error("Not a numeric operation");
        return action.policy;
    }

    staticParameter(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "StaticRead") throw new Error("Not a static read");
        return this.#data.refs.issue("type", action.variable.index());
    }

    #constant(): ScalarValue {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "StaticRead" && this.#owner.instance !== null) {
            const types = this.#data.headers.types();
            return types.staticValue(this.#owner.instance.type(types, action.variable));
        }
        const value = action?.kind === "Comptime" ? action.ready(this.#owner.instance?.ordinal ?? 0)
            : action?.kind === "ModuleConstant" ? action.value : null;
        if (value === null) throw new Error("Not a materialized constant");
        return value;
    }

    constantKind(): NumericKind | "String" | "Boolean" | "Absence" {
        const value = this.#constant();
        if (value === "Absence") return value;
        if (value === true || value === false) return "Boolean";
        return value.kind === "Text" ? "String" : value.domain;
    }

    constantText(): string {
        const value = this.#constant();
        if (value === "Absence" || value === true || value === false || value.kind !== "Text") throw new Error("Not a string constant");
        return value.value;
    }

    constantBoolean(): boolean {
        const value = this.#constant();
        if (value !== true && value !== false) throw new Error("Not a boolean constant");
        return value;
    }

    #constantBits(): NumericBits {
        const value = this.#constant();
        if (value === "Absence" || value === true || value === false || value.kind !== "Number") throw new Error("Not a numeric constant");
        return value.bits;
    }

    constantHigh(): uint32 { return this.#constantBits().high; }
    constantLow(): uint32 { return this.#constantBits().low; }

    literalHigh(): uint32 {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Numeric") throw new Error("Not a numeric literal");
        return action.bits.high;
    }

    literalLow(): uint32 {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Numeric") throw new Error("Not a numeric literal");
        return action.bits.low;
    }

    conversionRule(): ConversionRule {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Convert") throw new Error("Not a conversion");
        return action.target.rule;
    }

    #functionTarget(): DeclarationId {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "SourceCall") return action.target.declaration;
        if (action?.kind !== "FunctionValue" && action?.kind !== "FunctionTarget") throw new Error("Not a source function");
        return action.declaration;
    }

    local(): NodeRef {
        if (this.#role === "StaticArgument") {
            const source = this.#data.bindings.inputSource(this.#node);
            if (source?.kind === "Local") return this.#data.refs.issue("node", source.declaration.index());
        }
        const action = this.#data.bodies.actionAt(this.#node);
        if (action === null || (action.kind !== "ArrowParameter" && action.kind !== "ArrowParameterName"
            && action.kind !== "LocalName" && action.kind !== "DeclareLocal" && action.kind !== "BindLocal"
            && action.kind !== "LocalRead" && action.kind !== "LocalCopy" && action.kind !== "LocalPlace"
            && action.kind !== "ConditionalLocalWrite" && action.kind !== "InitializeLocal" && action.kind !== "ReplaceLocal")) throw new Error("Not a local binding");
        return this.#data.refs.issue("node", action.local.index());
    }

    indexMode(): "Constant" | "Bounded" | "Dynamic" {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "IndexRead" && action?.kind !== "IndexCopy" && action?.kind !== "IndexPlace") {
            throw new Error("Not an element selection");
        }
        if (action.index === "Bounded") return "Bounded";
        const actual = this.#owner.instance?.constantIndex(this.#node) ?? null;
        return action.index === "Dynamic" && actual === null ? "Dynamic" : "Constant";
    }

    storageType(): TypeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "LocalRead" && action?.kind !== "LocalCopy" && action?.kind !== "LocalPlace"
            && action?.kind !== "ParameterRead" && action?.kind !== "ParameterCopy"
            && action?.kind !== "ParameterPlace" && action?.kind !== "FieldRead"
            && action?.kind !== "IndexRead" && action?.kind !== "IndexCopy" && action?.kind !== "IndexPlace"
            && action?.kind !== "FieldCopy" && action?.kind !== "FieldPlace") throw new Error("Not a storage access");
        return this.#type(action.storage);
    }

    #requireLoop(): void {
        const form = this.#data.syntax.kind(this.#node);
        if (form !== "While" && form !== "For") throw new Error("Not a loop");
    }

    loopInitializer(): NodeRef | null {
        this.#requireLoop();
        const init = this.#data.syntax.loopInitializer(this.#node);
        return init === null ? null : this.#data.refs.issue("node", init.index());
    }

    loopTest(): NodeRef | null {
        this.#requireLoop();
        const test = this.#data.syntax.loopTest(this.#node);
        return test === null ? null : this.#data.refs.issue("node", test.index());
    }

    loopStep(): NodeRef | null {
        this.#requireLoop();
        const step = this.#data.syntax.loopStep(this.#node);
        return step === null ? null : this.#data.refs.issue("node", step.index());
    }

    loopBody(): NodeRef {
        this.#requireLoop();
        return this.#data.refs.issue("node", this.#data.syntax.loopBody(this.#node).index());
    }

    jumpTarget(): NodeRef {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Break" && action?.kind !== "Continue") throw new Error("Not a loop transfer");
        return this.#data.refs.issue("node", action.target.index());
    }

    branchOutcome(): BranchOutcome {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "Branch") throw new Error("Not a branch");
        return action.outcome;
    }

    requirementHead(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action?.kind === "MethodCall" ? action.target : action;
        if (method?.kind !== "MethodTarget" && method?.kind !== "MethodName") throw new Error("Not a method");
        return method.bound === null ? null : this.#data.refs.issue("node", method.bound.index());
    }

    receiverAccess(): ReceiverAccess | "Static" {
        if (this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") return "Static";
        if (this.#role === "Requirement" || this.#role === "Method" || this.#role === "MethodTemplate") {
            return this.#data.headers.receiverAccess(this.#owner.declaration);
        }
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action?.kind === "MethodCall" ? action.target : action;
        if (method?.kind !== "MethodTarget" && method?.kind !== "MethodName") throw new Error("Not a method");
        return method.access;
    }

    receiver(): NodeRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        const method = action?.kind === "MethodCall" ? action.target : action;
        if (method?.kind !== "MethodTarget" && method?.kind !== "MethodName") throw new Error("Not a selected method");
        return method.access === "Static" ? null : this.#data.refs.issue("node", method.base.index());
    }

    initializer(): DeclarationRef | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "FixedArrayZero" || action?.kind === "FixedArrayElements") return null;
        if (action?.kind !== "Construct") throw new Error("Not a construction");
        return action.initializer === null ? null : this.#data.refs.issue("declaration", action.initializer.declaration.index());
    }

    declaration(): DeclarationRef {
        if (this.#role === "StaticArgument") {
            const source = this.#data.bindings.inputSource(this.#node);
            if (source?.kind === "Constant") return this.#data.refs.issue("declaration", source.owner.index());
        }
        const decision = this.#data.bodies.actionAt(this.#node);
        if (decision?.kind === "ConstantRead" || decision?.kind === "OperatorCall" || decision?.kind === "OperatorUpdate") {
            return this.#data.refs.issue("declaration", decision.declaration.index());
        }
        if (decision?.kind === "FieldName" || decision?.kind === "FieldRead" || decision?.kind === "FieldCopy"
            || decision?.kind === "FieldPlace" || decision?.kind === "ConditionalFieldWrite" || decision?.kind === "InitializeField" || decision?.kind === "ReplaceField") {
            return this.#data.refs.issue("declaration", decision.field.index());
        }
        if (decision?.kind === "MethodCall" || decision?.kind === "MethodTarget" || decision?.kind === "MethodName") {
            const selected = decision.kind === "MethodCall" ? decision.target : decision;
            return this.#data.refs.issue("declaration", selected.declaration.index());
        }
        if (decision?.kind === "ClassQualifier") return this.#data.refs.issue("declaration", decision.declaration.index());
        if (this.#role === "Construct" || this.#role === "ConstructorTarget" || this.#role === "ConstructorName") {
            if (decision === null) throw new Error("Missing construction");
            const owner = this.#data.headers.types().nominalOwner(decision.type);
            return this.#data.refs.issue("declaration", owner.index());
        }
        if (this.#role === "FunctionValue" || this.#role === "FunctionTarget" || this.#role === "SourceCall") {
            return this.#data.refs.issue("declaration", this.#functionTarget().index());
        }
        if (this.#role === "TypeName" || this.#role === "TypeHead") {
            const type = this.#data.bindings.typeBinding(this.#node);
            if (type?.kind !== "Source") throw new Error("Not a source type");
            return this.#data.refs.issue("declaration", type.owner.index());
        }
        if (this.#role !== "ModuleConstant" && this.#role !== "Requirement" && this.#role !== "Interface"
            && this.#role !== "Method" && this.#role !== "StaticMethod" && this.#role !== "MethodTemplate"
            && this.#role !== "StaticMethodTemplate" && this.#role !== "Field" && this.#role !== "Constructor" && this.#role !== "ConstructorTemplate"
            && this.#role !== "Class" && this.#role !== "Function" && this.#role !== "FunctionTemplate" && this.#role !== "DefiningName" && this.#role !== "TypeAlias"
            && this.#role !== "TypeParameters" && this.#role !== "TypeParameter" && this.#role !== "TypeParameterName") {
            throw new Error("Not a declaration use");
        }
        return this.#data.refs.issue("declaration", this.#owner.declaration.index());
    }

    callableType(): TypeRef {
        if (this.#role === "Requirement" || this.#role === "Function" || this.#role === "FunctionTemplate"
            || this.#role === "Constructor" || this.#role === "ConstructorTemplate"
            || this.#role === "Method" || this.#role === "MethodTemplate"
            || this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") {
            return this.#type(this.#data.headers.callableType(this.#owner.declaration));
        }
        const action = this.#data.bodies.actionAt(this.#node);
        const signature = action === null ? null : selectedSignature(action);
        if (signature === null) throw new Error("Not a function or call");
        return this.#type(signature);
    }

    callee(): NodeRef {
        if (this.#role !== "ExplicitMove" && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return this.#data.refs.issue("node", this.#data.syntax.child(this.#node, 0).index());
    }

    #arguments(): TypeList | null {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "OperatorCall" || action?.kind === "OperatorUpdate" || action?.kind === "MethodTarget"
            || action?.kind === "MethodName" || action?.kind === "FunctionTarget") return action.actuals;
        if (action?.kind === "SourceCall" || action?.kind === "MethodCall") return action.target.actuals;
        throw new Error("No named selection");
    }

    typeArgumentCount(): uint32 {
        return this.#arguments()?.count() ?? 0;
    }

    typeArgument(position: uint32): TypeRef {
        const argumentsList = this.#arguments();
        if (argumentsList === null) throw new RangeError("No type arguments");
        return this.#type(argumentsList.at(position));
    }

    argumentCount(): uint32 {
        if (this.#role !== "OperatorCall" && this.#role !== "OperatorUpdate" && this.#role !== "ExplicitMove"
            && this.#role !== "MethodCall" && this.#role !== "SourceCall" && this.#role !== "ValueCall" && this.#role !== "TypeTest" && this.#role !== "ExplicitCopy" && this.#role !== "Convert"
            && this.#role !== "Construct" && this.#role !== "FixedArrayZero" && this.#role !== "FixedArrayElements"
            && this.#role !== "FinFrom") throw new Error("Not an invocation");
        return this.#data.syntax.argumentCount(this.#node);
    }

    argumentAt(slot: uint32): NodeRef {
        if (!isUint32(slot) || slot >= this.argumentCount()) throw new RangeError("Invalid argument");
        return this.#data.refs.issue("node", this.#data.syntax.argument(this.#node, slot).index());
    }

    receiverPlace(): "Whole" | "Payload" {
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind !== "MethodCall" || action.target.access !== "Mut") throw new Error("Not an exclusive receiver");
        return this.#data.bodies.takesPayload(action.target.base) ? "Payload" : "Whole";
    }

    updatePlace(): "Whole" | "Payload" {
        if (this.#role !== "Compound" && this.#role !== "OperatorUpdate") throw new Error("Not an update");
        const actual = this.#data.syntax.child(this.#node, 0);
        return this.#data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    argumentPlace(slot: uint32): "Whole" | "Payload" {
        if (this.argumentAccess(slot) !== "MutArgument") throw new Error("Not an exclusive argument");
        const actual = this.#data.syntax.argument(this.#node, slot);
        return this.#data.bodies.takesPayload(actual) ? "Payload" : "Whole";
    }

    argumentAccess(slot: uint32): ArgumentAccess | "MoveArgument" {
        if (!isUint32(slot) || slot >= this.argumentCount()) throw new RangeError("Invalid argument");
        const action = this.#data.bodies.actionAt(this.#node);
        if (action?.kind === "FixedArrayElements") return "OwnedArgument";
        const signature = action === null ? null : selectedSignature(action);
        if (action?.kind === "ExplicitMove") return "MoveArgument";
        if (signature === null) throw new Error("Missing invocation signature");
        return this.#data.headers.types().parameterAccess(signature, slot);
    }

    entry(): EntryRef {
        const method = this.#data.bodies.actionAt(this.#node);
        if (method?.kind === "OperatorCall" || method?.kind === "OperatorUpdate") {
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, method.declaration);
            if (entry === null) throw new Error("Missing operator entry");
            return this.#data.refs.issue("entry", entry.index());
        }
        if (method?.kind === "MethodCall" || method?.kind === "MethodTarget" || method?.kind === "MethodName") {
            const target = method.kind === "MethodCall" ? method.target : method;
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, target.declaration);
            if (entry === null) throw new Error("No concrete method entry");
            return this.#data.refs.issue("entry", entry.index());
        }
        if (this.#role === "Construct") {
            const action = this.#data.bodies.actionAt(this.#node);
            if (action?.kind !== "Construct" || action.initializer === null) throw new Error("No source initializer");
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, action.initializer.declaration);
            if (entry === null) throw new Error("No concrete initializer entry");
            return this.#data.refs.issue("entry", entry.index());
        }
        if (this.#role === "FunctionValue" || this.#role === "FunctionTarget" || this.#role === "SourceCall") {
            const entry = this.#data.bodies.selectedEntry(this.#node, this.#owner, this.#functionTarget());
            if (entry === null) throw new Error("Missing function entry");
            return this.#data.refs.issue("entry", entry.index());
        }
        if ((this.#role !== "Function" && this.#role !== "Constructor"
            && this.#role !== "Method" && this.#role !== "StaticMethod") || this.#owner.entry === null) throw new Error("Not an executable function");
        return this.#data.refs.issue("entry", this.#owner.entry.index());
    }

    parameterPosition(): uint32 | null { return this.#data.bodies.parameterAt(this.#node); }

    type(): TypeRef {
        if (this.#role === "Interface") throw new Error("An interface is not a value type");
        if (this.#role === "Requirement" || this.#role === "Function" || this.#role === "FunctionTemplate"
            || this.#role === "Constructor" || this.#role === "ConstructorTemplate"
            || this.#role === "Method" || this.#role === "MethodTemplate"
            || this.#role === "StaticMethod" || this.#role === "StaticMethodTemplate") throw new Error("Use callableType for functions");
        const type = this.#data.bodies.actionAt(this.#node)?.type ?? this.#data.headers.typeAt(this.#node);
        if (type === null) throw new Error("Expected a typed use");
        return this.#type(type);
    }

    scope(): ScopeRef {
        if ((this.#role !== "Block" && this.#data.syntax.kind(this.#node) !== "For") || this.#owner.body === null) {
            throw new Error("Not a lexical scope");
        }
        return this.#data.refs.issue("scope", this.#data.bindings.scopeOf(this.#node).index());
    }
}
