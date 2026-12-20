import type { PatternOperation, CopyOperation, ConversionRule, NumericKind, OverflowScope, Scalar } from "../model/core.js";
import { ContextId, DeclarationId, EntryId, NodeId, ScopeId, TypeId } from "../model/ids.js";
import { type ArithmeticPolicy, type NumericOperator, policy } from "../model/operators.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import { Uint32Vector } from "../platform/uint32-vector.js";
import { Substitutions } from "../types/substitution.js";
import type { NumericBits } from "../types/numbers.js";
import type { Syntax } from "../syntax/tree.js";

type CallableUse = "Method" | "MethodTemplate" | "StaticMethod" | "StaticMethodTemplate"
    | "Constructor" | "ConstructorTemplate" | "Function" | "FunctionTemplate";
type DeclarationUse = "Field" | "Class" | "TypeAlias" | CallableUse;
type HeaderUse = "TypeArguments" | "Implements" | DeclarationUse | "ReceiverParameter" | "ReceiverName" | "Static" | "Private" | "Public" | "Readonly" | "Decorator" | "DecoratorName" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation" | "Block"
    | "SignatureInput" | "SignatureName" | "TypeName" | "TypeHead"
    | "TypeParameters" | "TypeParameter" | "TypeParameterName";

type Evaluation = "ClassQualifier" | "ReceiverCopy" | "Receiver" | "ConstructorTarget" | "ConstructorName" | "LiteralSign" | "True" | "False" | "String" | "Absence" | "Group" | "Not" | "AndThen" | "OrElse"
    | "Equal" | "NotEqual" | "Conditional" | "Return" | "Discard";
type FieldUse = "ConditionalFieldWrite" | "FieldName" | "FieldRead" | "FieldCopy" | "FieldPlace" | "InitializeField" | "ReplaceField";
type LocalUse = "ConditionalLocalWrite" | "LocalName" | "DeclareLocal" | "BindLocal" | "LocalRead" | "LocalCopy" | "LocalPlace" | "InitializeLocal" | "ReplaceLocal";
type Access = "ParameterRead" | "ParameterCopy" | "ParameterPlace" | "ReplaceParameter";
type NamedUse = "FunctionValue" | "FunctionTarget";
export type UseKind = "TypeTest" | "PatternTarget" | "Branch" | "ExplicitCopy" | "CopyTarget" | LocalUse | "MethodCall" | "MethodTarget" | "MethodName" | "Construct" | FieldUse | "Compound" | "Arithmetic" | "OverflowTarget" | "CheckOverflow" | "Numeric" | HeaderUse | Evaluation | Access | NamedUse | "SourceCall" | "ValueCall" | "ConversionTarget" | "Convert";
export type ExitKind = "Normal" | "Return" | "NoReturn";
export type Action = TypeTest | PatternTarget | Branch | CopyTarget | ExplicitCopy | LocalAction | MethodCall | MethodSelection | Construction | FieldAction | Arithmetic | OverflowAction | NumericAction | EvaluationAction | ParameterAccess | NamedFunction | SourceCall | ValueCall | ConversionTarget | Conversion;

export type BranchOutcome = "Then" | "Else" | "Either" | "Neither";

export class Branch {
    readonly kind: "Branch" = "Branch";
    readonly type: TypeId;
    readonly outcome: BranchOutcome;

    constructor(type: TypeId, outcome: BranchOutcome) {
        this.type = type;
        this.outcome = outcome;
    }
}

export class LocalAction {
    readonly kind: LocalUse;
    readonly type: TypeId;
    readonly local: NodeId;

    constructor(kind: LocalUse, type: TypeId, local: NodeId) {
        this.kind = kind;
        this.type = type;
        this.local = local;
    }
}

export class MethodSelection {
    readonly kind: "MethodTarget" | "MethodName";
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly base: NodeId;
    readonly access: "Static" | "Read" | "Mut";

    constructor(kind: "MethodTarget" | "MethodName", type: TypeId, declaration: DeclarationId,
        base: NodeId, access: "Static" | "Read" | "Mut") {
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.base = base;
        this.access = access;
    }
}

export class MethodCall {
    readonly kind: "MethodCall" = "MethodCall";
    readonly type: TypeId;
    readonly target: MethodSelection;

    constructor(type: TypeId, target: MethodSelection) {
        if (target.kind !== "MethodTarget") throw new Error("Missing method target");
        this.type = type;
        this.target = target;
    }
}

export class FieldAction {
    readonly kind: FieldUse;
    readonly type: TypeId;
    readonly field: DeclarationId;

    constructor(kind: FieldUse, type: TypeId, field: DeclarationId) {
        this.kind = kind;
        this.type = type;
        this.field = field;
    }
}

export class Initializer {
    readonly declaration: DeclarationId;
    readonly signature: TypeId;

    constructor(declaration: DeclarationId, signature: TypeId) {
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class Construction {
    readonly kind: "Construct" = "Construct";
    readonly type: TypeId;
    readonly initializer: Initializer | null;

    constructor(type: TypeId, initializer: Initializer | null) {
        this.type = type;
        this.initializer = initializer;
    }
}

export class Arithmetic {
    readonly kind: "Arithmetic" | "Compound";
    readonly operator: NumericOperator;
    readonly domain: NumericKind;
    readonly policy: ArithmeticPolicy;
    readonly type: TypeId;

    constructor(kind: "Arithmetic" | "Compound", operator: NumericOperator, domain: NumericKind, type: TypeId, checked: boolean) {
        this.kind = kind;
        this.operator = operator;
        this.domain = domain;
        this.policy = policy(operator, domain, checked);
        this.type = type;
    }
}

export class OverflowAction {
    readonly kind: "OverflowTarget" | "CheckOverflow";
    readonly scope: OverflowScope;
    readonly type: TypeId;

    constructor(kind: "OverflowTarget" | "CheckOverflow", scope: OverflowScope, type: TypeId) {
        this.kind = kind;
        this.scope = scope;
        this.type = type;
    }
}

export class NumericAction {
    readonly kind: "Numeric" = "Numeric";
    readonly type: TypeId;
    readonly bits: NumericBits;

    constructor(type: TypeId, bits: NumericBits) {
        this.type = type;
        this.bits = bits;
    }
}

export class EvaluationAction {
    readonly kind: Evaluation;
    readonly type: TypeId;

    constructor(kind: Evaluation, type: TypeId) {
        this.kind = kind;
        this.type = type;
    }
}

export class ParameterAccess {
    readonly kind: Access;
    readonly type: TypeId;
    readonly parameter: uint32;

    constructor(kind: Access, type: TypeId, parameter: uint32) {
        this.kind = kind;
        this.type = type;
        this.parameter = parameter;
    }
}

export class NamedFunction {
    readonly kind: NamedUse;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly slot: uint32;

    constructor(kind: NamedUse, type: TypeId, declaration: DeclarationId, slot: uint32) {
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.slot = slot;
    }
}

export class PatternTarget {
    readonly kind: "PatternTarget" = "PatternTarget";
    readonly type: TypeId;
    readonly operation: PatternOperation;
    readonly pattern: TypeId;

    constructor(signature: TypeId, operation: PatternOperation, pattern: TypeId) {
        this.type = signature;
        this.operation = operation;
        this.pattern = pattern;
    }
}

export class TypeTest {
    readonly kind: "TypeTest" = "TypeTest";
    readonly type: TypeId;
    readonly target: PatternTarget;

    constructor(type: TypeId, target: PatternTarget) {
        this.type = type;
        this.target = target;
    }
}

export class CopyTarget {
    readonly kind: "CopyTarget" = "CopyTarget";
    readonly type: TypeId;
    readonly operation: CopyOperation;

    constructor(signature: TypeId, operation: CopyOperation) {
        this.type = signature;
        this.operation = operation;
    }
}

export class ExplicitCopy {
    readonly kind: "ExplicitCopy" = "ExplicitCopy";
    readonly type: TypeId;
    readonly target: CopyTarget;

    constructor(type: TypeId, target: CopyTarget) {
        this.type = type;
        this.target = target;
    }
}

export class ConversionTarget {
    readonly kind: "ConversionTarget" = "ConversionTarget";
    readonly type: TypeId;
    readonly scalar: Scalar;
    readonly rule: ConversionRule;

    constructor(signature: TypeId, scalar: Scalar, rule: ConversionRule) {
        this.rule = rule;
        this.type = signature;
        this.scalar = scalar;
    }
}

export class Conversion {
    readonly kind: "Convert" = "Convert";
    readonly type: TypeId;
    readonly target: ConversionTarget;

    readonly policy: ArithmeticPolicy;

    constructor(result: TypeId, target: ConversionTarget, checked: boolean) {
        this.type = result;
        this.target = target;
        this.policy = target.rule === "IntegerModulo" ? (checked ? "Checked" : "Wrapping")
            : target.rule === "Preserve" ? "Exact" : "IEEE";
    }
}

export class SourceCall {
    readonly kind: "SourceCall" = "SourceCall";
    readonly type: TypeId;
    readonly target: NamedFunction;

    constructor(result: TypeId, target: NamedFunction) {
        if (target.kind !== "FunctionTarget") throw new Error("Missing source target");
        this.type = result;
        this.target = target;
    }
}

export class ValueCall {
    readonly kind: "ValueCall" = "ValueCall";
    readonly type: TypeId;
    readonly signature: TypeId;

    constructor(result: TypeId, signature: TypeId) {
        this.type = result;
        this.signature = signature;
    }
}

export function selectedSignature(action: Action): TypeId | null {
    switch (action.kind) {
        case "MethodCall":
        case "SourceCall":
        case "TypeTest":
        case "ExplicitCopy":
        case "Convert": return action.target.type;
        case "Construct": return action.initializer?.signature ?? null;
        case "ValueCall": return action.signature;
        default: return null;
    }
}

class Sites {
    private headers = new List<HeaderUse | null>();
    private details: Uint32Vector;
    private actions = new List<Action>();

    constructor(nodes: uint32) { this.details = new Uint32Vector(nodes); }

    add(this: mut<Sites>, header: HeaderUse | null, slot: uint32 | null): void {
        this.headers.append(header);
        this.details.append(slot === null ? 0 : slot + 1);
    }

    decide(this: mut<Sites>, node: NodeId, action: Action): void {
        const index = node.index();
        if (this.headers.at(index) !== null || this.details.at(index) !== 0) throw new Error("Unexpected body decision");
        this.actions.append(action);
        this.details.replace(index, this.actions.count());
    }

    action(node: NodeId): Action | null {
        const index = node.index();
        if (this.headers.at(index) !== null) return null;
        const slot = this.details.at(index);
        return slot === 0 ? null : this.actions.at(slot - 1);
    }

    parameterAt(node: NodeId): uint32 | null {
        if (this.headers.at(node.index()) === null) {
            const action = this.action(node);
            if (action === null || (action.kind !== "ParameterRead" && action.kind !== "ParameterCopy"
                && action.kind !== "ParameterPlace" && action.kind !== "ReplaceParameter")) return null;
            return action.parameter;
        }
        const slot = this.details.at(node.index());
        return slot === 0 ? null : slot - 1;
    }

    role(node: NodeId): UseKind | null {
        return this.headers.at(node.index()) ?? this.action(node)?.kind ?? null;
    }
}

export class Completion {
    readonly kind: ExitKind;
    readonly source: NodeId;

    constructor(kind: ExitKind, source: NodeId) {
        this.kind = kind;
        this.source = source;
    }
}

export class CheckedBody {
    private readonly definition: uint32;
    private readonly site: uint32;
    private readonly block: uint32;
    private readonly local: uint32;
    private readonly signature: uint32;
    private readonly result: uint32;
    private readonly exits: List<Completion>;

    constructor(declaration: DeclarationId, site: NodeId, block: NodeId, scope: ScopeId,
        callable: TypeId, result: TypeId, exits: List<Completion>) {
        this.exits = exits;
        this.definition = declaration.index();
        this.site = site.index();
        this.block = block.index();
        this.local = scope.index();
        this.signature = callable.index();
        this.result = result.index();
    }

    declaration(): DeclarationId { return new DeclarationId(this.definition); }
    functionNode(): NodeId { return new NodeId(this.site); }
    body(): NodeId { return new NodeId(this.block); }
    scope(): ScopeId { return new ScopeId(this.local); }
    callableType(): TypeId { return new TypeId(this.signature); }
    resultType(): TypeId { return new TypeId(this.result); }
    exitCount(): uint32 { return this.exits.count(); }
    exit(position: uint32): Completion { return this.exits.at(position); }
}

export class CheckedContext {
    readonly declaration: DeclarationId;
    readonly entry: EntryId | null;
    readonly body: CheckedBody | null;

    constructor(declaration: DeclarationId, body: CheckedBody | null, entry: EntryId | null) {
        this.declaration = declaration;
        this.body = body;
        this.entry = entry;
    }
}

export class Bodies {
    private readonly entries: Uint32Vector;
    private readonly contexts: List<CheckedContext | null>;
    private readonly declarations: Uint32Vector;
    private readonly sites: Sites;

    constructor(entries: Uint32Vector, contexts: List<CheckedContext | null>, declarations: Uint32Vector,
        sites: Sites) {
        this.entries = entries;
        this.contexts = contexts;
        this.declarations = declarations;
        this.sites = sites;
    }

    count(): uint32 { return this.entries.count(); }
    entry(id: EntryId): CheckedBody {
        const body = this.context(this.contextOf(id)).body;
        if (body === null) throw new Error("Missing executable body");
        return body;
    }

    contextCount(): uint32 { return this.contexts.count(); }

    context(id: ContextId): CheckedContext {
        const row = this.contexts.at(id.index());
        if (row === null) throw new Error("Unresolved context");
        return row;
    }

    contextOf(entry: EntryId): ContextId {
        return new ContextId(this.entries.at(entry.index()));
    }

    entryFor(declaration: DeclarationId): EntryId | null {
        return this.contexts.at(declaration.index())?.entry ?? null;
    }

    contextFor(node: NodeId): ContextId | null {
        const occurrence = this.declarations.at(node.index());
        if (occurrence === 0 || this.contexts.at(occurrence - 1) === null) return null;
        return new ContextId(occurrence - 1);
    }

    parameterAt(node: NodeId): uint32 | null { return this.sites.parameterAt(node); }
    actionAt(node: NodeId): Action | null { return this.sites.action(node); }

    useAt(node: NodeId, context: ContextId): UseKind | null {
        const owner = this.contextFor(node);
        if (owner === null || owner.index() !== context.index()) return null;
        return this.sites.role(node);
    }

    exitOf(scope: ScopeId, context: ContextId): CheckedBody | null {
        const body = this.context(context).body;
        return body !== null && body.scope().index() === scope.index() ? body : null;
    }
}

export class BodyBuilder {
    readonly substitutions = new Substitutions();
    private entries: Uint32Vector | null;
    private contexts = new List<CheckedContext | null>();
    private declarations: Uint32Vector;
    private sites: Sites;

    constructor(nodes: uint32) {
        this.entries = new Uint32Vector(nodes);
        this.declarations = new Uint32Vector(nodes);
        this.sites = new Sites(nodes);
    }

    outsideDeclarations(this: mut<BodyBuilder>, limit: uint32): void {
        if (this.entries === null) throw new Error("Closed bodies");
        while (this.declarations.count() < limit) {
            this.declarations.append(0);
            this.sites.add(null, null);
        }
    }

    private associate(this: mut<BodyBuilder>, node: NodeId, role: HeaderUse | null, declaration: DeclarationId,
        slot: uint32 | null): void {
        if (node.index() !== this.declarations.count()) throw new Error("Use outside syntax order");
        this.declarations.append(declaration.index() + 1);
        this.sites.add(role, slot);
    }

    private annotation(this: mut<BodyBuilder>, syntax: Syntax, start: NodeId, end: uint32,
        declaration: DeclarationId, slot: uint32 | null): void {
        for (let index = start.index(); index < end; index += 1) {
            const type = new NodeId(index);
            const kind = syntax.kind(type);
            if (kind === "TypeName" || kind === "TypeHead") this.associate(type, kind, declaration, slot);
            else if (kind === "SignatureInput") this.associate(type, "SignatureInput", declaration, slot);
            else if (kind === "BindingName") this.associate(type, "SignatureName", declaration, slot);
            else this.associate(type, "Annotation", declaration, slot);
        }
    }

    private head(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        kind: DeclarationUse): void {
        this.associate(definition, kind, declaration, null);
        const annotation = syntax.decorator(definition);
        if (annotation !== null) {
            this.associate(annotation, "Decorator", declaration, null);
            this.associate(syntax.child(annotation, 0), "DecoratorName", declaration, null);
        } else {
            const count = syntax.namePosition(definition);
            for (let index: uint32 = 0; index < count; index += 1) {
                const modifier = syntax.child(definition, index);
                const form = syntax.kind(modifier);
                if (form !== "Private" && form !== "Public" && form !== "Readonly" && form !== "Static") throw new Error("Unexpected modifier");
                this.associate(modifier, form, declaration, null);
            }
        }
        this.associate(syntax.definitionName(definition), "DefiningName", declaration, null);
        const list = syntax.typeParameters(definition);
        if (list !== null) {
            this.associate(list, "TypeParameters", declaration, null);
            for (let position: uint32 = 0; position < syntax.childCount(list); position += 1) {
                const binder = syntax.child(list, position);
                this.associate(binder, "TypeParameter", declaration, null);
                this.associate(syntax.child(binder, 0), "TypeParameterName", declaration, null);
            }
        }
    }

    typeDeclaration(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId, end: uint32,
        valid: boolean): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Type outside declaration order");
        this.contexts.append(valid ? new CheckedContext(declaration, null, null) : null);
        const kind = syntax.kind(definition);
        if (kind !== "Field" && kind !== "TypeAlias" && kind !== "Class") throw new Error("Expected type declaration");
        this.head(syntax, declaration, definition, kind);
        const implementations = syntax.implementations(definition);
        if (implementations !== null) {
            this.associate(implementations, "Implements", declaration, null);
            for (let index: uint32 = 0; index < syntax.childCount(implementations); index += 1) {
                this.associate(syntax.child(implementations, index), "TypeHead", declaration, null);
            }
        }
        if (kind === "Field") this.annotation(syntax, syntax.fieldType(definition), end, declaration, null);
        if (kind === "TypeAlias") this.annotation(syntax, syntax.aliasTarget(definition), end, declaration, null);
    }

    begin(this: mut<BodyBuilder>, syntax: Syntax, declaration: DeclarationId, definition: NodeId,
        annotation: NodeId | null, block: NodeId, extent: uint32): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        const template = syntax.isTemplate(declaration.index());
        const form = syntax.kind(definition);
        const kind = form === "Constructor" ? template ? "ConstructorTemplate" : "Constructor"
            : form === "Method" ? template ? "MethodTemplate" : "Method"
            : form === "StaticMethod" ? template ? "StaticMethodTemplate" : "StaticMethod"
            : template ? "FunctionTemplate" : "Function";
        this.head(syntax, declaration, definition, kind);
        const receiver = syntax.receiver(definition);
        if (receiver !== null) {
            this.associate(receiver, "ReceiverParameter", declaration, null);
            this.associate(syntax.child(receiver, 0), "ReceiverName", declaration, null);
            this.annotation(syntax, syntax.child(receiver, 1), syntax.subtreeEnd(receiver), declaration, null);
        }
        for (let slot: uint32 = 0; slot < syntax.parameterCount(definition); slot += 1) {
            const parameter = syntax.parameter(definition, slot);
            this.associate(parameter, "Parameter", declaration, slot);
            this.associate(syntax.child(parameter, 0), "ParameterName", declaration, slot);
            const end = slot + 1 === syntax.parameterCount(definition) ? annotation ?? block : syntax.parameter(definition, slot + 1);
            this.annotation(syntax, syntax.child(parameter, 1), end.index(), declaration, slot);
        }
        if (annotation !== null) this.annotation(syntax, annotation, block.index(), declaration, null);
        this.associate(block, "Block", declaration, null);
        let position = block.index() + 1;
        while (position < extent) {
            const node = new NodeId(position);
            const form = syntax.kind(node);
            this.associate(node, form === "Block" || form === "TypeArguments" ? form : null, declaration, null);
            position += 1;
            if (form === "Let" || form === "Const" || form === "UninitializedLet") {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                const annotation = syntax.localType(node);
                if (annotation !== null) {
                    position = syntax.subtreeEnd(annotation);
                    this.annotation(syntax, annotation, position, declaration, null);
                }
            } else if (form === "TypeArguments") {
                position = syntax.subtreeEnd(node);
                this.annotation(syntax, syntax.child(node, 0), position, declaration, null);
            } else if (form === "ConstructorTarget") {
                this.associate(syntax.child(node, 0), null, declaration, null);
                position += 1;
                if (syntax.childCount(node) > 1) {
                    position = syntax.subtreeEnd(node);
                    this.annotation(syntax, syntax.child(node, 1), position, declaration, null);
                }
            }
        }
    }

    decide(this: mut<BodyBuilder>, node: NodeId, action: Action): void {
        if (this.entries === null) throw new Error("Closed bodies");
        this.sites.decide(node, action);
    }

    action(node: NodeId): Action | null { return this.sites.action(node); }

    complete(this: mut<BodyBuilder>, declaration: DeclarationId, body: CheckedBody | null): void {
        if (this.entries === null) throw new Error("Closed bodies");
        if (this.contexts.count() !== declaration.index()) throw new Error("Body outside declaration order");
        if (body === null) {
            this.contexts.append(null);
            return;
        }
        const role = this.sites.role(body.functionNode());
        const template = role === "FunctionTemplate" || role === "ConstructorTemplate"
            || role === "MethodTemplate" || role === "StaticMethodTemplate";
        const entry = template ? null : new EntryId(this.entries.count());
        this.contexts.append(new CheckedContext(declaration, body, entry));
        if (entry !== null) this.entries.append(declaration.index());
    }

    finish(this: mut<BodyBuilder>): Bodies {
        const entries = this.entries;
        if (entries === null) throw new Error("Closed bodies");
        this.entries = null;
        return new Bodies(entries, this.contexts, this.declarations, this.sites);
    }
}
