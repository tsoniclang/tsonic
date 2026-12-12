import type { Diagnostic, Result } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, TyId } from "../ids/contract.js";
import { encodeBodyId } from "../ids/index.js";
import type { BindingVector, BodyInstance, Signature } from "../ir-types/contract.js";
import type { ArrowFunction, CheckedPhase, EnumDeclaration, EnumMember, Expression, FunctionDeclaration, FunctionExpression, HirLocal, Identifier, ParameterDeclaration, SourceFile, Statement, TypeNode, VariableDeclaration } from "../ir-hir/contract.js";
import type { ClassDeclaration, ClassElement, ComputedPropertyName, ConstructorDeclaration, GetAccessorDeclaration, MethodDeclaration, PropertyDeclaration, PropertyName, SetAccessorDeclaration } from "../ir-hir/contract.js";
import { checkedClassFieldPlacementOf } from "../ir-hir/index.js";
import type { TirBody, TirDefaultInitializer, TirModuleRoot, TirModuleStatement, TirReadyCallable, TypedBodyTemplate, TypedClosure, TypedParameter, TypedPhase } from "../ir-tir/contract.js";
import { admitTypePublicationStep, internType, refuseTypeConstruction, typePublicationRefusalOf } from "../ir-types/index.js";
import type { AttachDefault, ElaborateDeps, ElaborationCause, ElaborationChild, ElaborationNoResult } from "./contract.js";
import { callableTypeHeader, classBodylessMember, classTypeHeader, declarationAlias, declarationFunction, declarationInterface, declarationModifiers as modifiers, declarationName as name, declarationType as annotation, propertyName } from "./declarations.js";
import { elaborateExport, elaborateImport, moduleLinkRefusal } from "./imports.js";
import { inheritedFieldOf } from "./class-construction.js";

function defect(message: string): never {
  return throwInvariant({ owner: "elaborate", query: null, origin: null, message });
}

const templateOf = (body: TirBody): TypedBodyTemplate => ({ body: body.body, lexicalBindings: body.lexicalBindings, dependence: body.dependence });

export const attachDefault: AttachDefault = (deps, owner, unopened, ready) => {
  if (owner.initializer !== unopened) return defect("A required default may be attached to its actual checked slot only once.");
  const binding = owner.tsonic;
  if (!("storage" in binding) || !("initializer" in binding)) return defect("A required default belongs to an actual named slot.");
  const root = ready.root;
  if (root.kind === "SourceFile" || root.kind === "Block"
    || (owner.kind === "Parameter" ? ready.owner !== owner.tsonic.declaration
      : ready.body !== encodeBodyId({ owner: ready.owner, role: "initializer", ordinal: 0 }))
    || ready.body !== binding.initializer
    || root.id !== unopened.root.id || root.parent !== owner.id
    || ready.completion !== binding.storage || deps.signatureOf(ready.signature).result !== ready.completion)
    return defect("A completed default must retain its checked owner, expression and selected result.");
  const owned: { initializer: TirDefaultInitializer } = owner;
  owned.initializer = { kind: "ready-default", root };
  return { kind: "ok", value: undefined, diagnostics: [] };
};

export function elaborateParameter<State>(deps: ElaborateDeps<State>, node: ParameterDeclaration<CheckedPhase>, body: BodyId, selected: TypedParameter,
  initializer: ParameterDeclaration<TypedPhase>["initializer"]): Result<ParameterDeclaration<TypedPhase> & {
    initializer: ParameterDeclaration<TypedPhase>["initializer"];
  }> {
  if (node.name.kind !== "Identifier" || node.name.tsonic.role !== "declaration-name"
    || node.name.tsonic.declaration.kind !== "local") return defect("not elaborated yet: a nonlocal parameter declaration.");
  const local = node.name.tsonic.declaration.local;
  if (selected.local === null || local.body !== body || local.body !== selected.local.body || local.local !== selected.local.local)
    return defect("A parameter has no actual typed-body local association.");
  if (node.initializer === null ? initializer.kind !== "none" || selected.initializer !== null
    : initializer.kind === "none" || initializer.root.id !== node.initializer.id || initializer.root.parent !== node.id || selected.initializer === null)
    return defect("A parameter retains exactly its separately completed initializer syntax.");
  const type = annotation(deps, node.type);
  if (type.kind === "refused") return type;
  return { kind: "ok", diagnostics: [], value: { ...node, modifiers: modifiers(node.modifiers),
    dotDotDotToken: node.dotDotDotToken === null ? null : { ...node.dotDotDotToken, tsonic: null },
    questionToken: node.questionToken === null ? null : { ...node.questionToken, tsonic: null },
    name: name(node.name, selected.storage), type: type.value, initializer, tsonic: selected } };
}

function callableResult<State>(deps: ElaborateDeps<State>, node: FunctionDeclaration<CheckedPhase> | FunctionExpression<CheckedPhase>
  | ArrowFunction<CheckedPhase> | ClassCallable, body: TirBody, signature: Signature): Extract<Result<never>, { kind: "refused" }> | null {
  const invalid = () => defect("The typed body must retain its actual placed signature and completion.");
  if (signature.kind !== "call" || signature.declaration !== body.owner) return invalid();
  if (!body.asynchronous && !body.generator)
    return signature.result === body.completion && body.yielded === null && body.sent === null ? null : invalid();
  const stopped = admitTypePublicationStep(deps.typeWork, 10 + body.body.length);
  if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "elaborateBody", key: body.body });
  const source = deps.bodyOf(body.body);
  if (source === null || source.body !== body.body || source.owner !== body.owner || source.root !== node.body) return invalid();
  const suspension = source.suspension;
  if (suspension === null || suspension.kind === "placed-async"
    || (suspension.kind !== "async") !== body.generator || (suspension.kind !== "generator") !== body.asynchronous)
    return invalid();
  const completion = suspension.completion;
  if (completion.kind !== "available" || completion.value.type !== body.completion) return invalid();
  const start = completion.value.component.path[0];
  if (start?.kind !== "result") return invalid();
  const original = deps.signatureOf(start.signature);
  if (original.declaration !== source.owner || original.result !== signature.result) return invalid();
  if (suspension.kind === "async") return body.yielded === null && body.sent === null ? null : invalid();
  const channels = admitTypePublicationStep(deps.typeWork, 4);
  if (channels !== null) return refuseTypeConstruction(deps.typeWork, channels, node.origin, { query: "elaborateBody", key: body.body });
  const yielded = suspension.yielded;
  const sent = suspension.sent;
  return yielded.kind === "available" && yielded.value.type === body.yielded && sent.kind === "available" && sent.value.type === body.sent ? null : invalid();
}

function callable<State>(deps: ElaborateDeps<State>, node: FunctionDeclaration<CheckedPhase>, body: TirBody): Result<TirReadyCallable> {
  const checked = node.tsonic;
  if (body.body !== checked.body || body.owner !== checked.definition || body.root.kind !== "Block")
    return defect("A module function requires its actual completed callable body.");
  if (node.name === null) return defect("not elaborated yet: an unnamed module callable.");
  const [endpoint] = checked.signatures;
  if (checked.signatures.length !== 1 || endpoint?.body !== body.body || endpoint.declaration !== checked.definition || endpoint.role !== "api-body")
    return defect("not elaborated yet: a separate advertised or unrelated callable endpoint.");
  const signature = deps.signatureOf(body.signature);
  const refusal = callableResult(deps, node, body, signature);
  if (refusal !== null) return refusal;
  if (node.parameters.nodes.length !== body.params.length)
    return defect("The selected callable header must retain exactly its actual parameter inventory.");
  const header = callableTypeHeader(deps, node);
  if (header.kind === "refused") return header;
  return { kind: "ok", diagnostics: [], value: { ...node, ...header.value, name: name(node.name, null), modifiers: modifiers(node.modifiers),
    parameters: { ...node.parameters, nodes: node.parameters.nodes.map((item, index) => {
      const selected = body.params[index];
      if (selected === undefined || selected.id !== item.id || selected.parent !== item.parent)
        return defect("The selected callable must reuse its actual typed parameter occurrences.");
      return selected;
    }) },
    asteriskToken: node.asteriskToken === null ? null : { ...node.asteriskToken, tsonic: null }, body: body.root,
    tsonic: { definition: checked.definition, parameters: checked.parameters, signatures: checked.signatures,
      template: templateOf(body), attributes: checked.attributes } } };
}

export function elaborateClosure<State>(deps: ElaborateDeps<State>, node: ArrowFunction<CheckedPhase> | FunctionExpression<CheckedPhase>,
  child: TirBody, value: Omit<TypedClosure, "callable">): Result<ArrowFunction<TypedPhase> | FunctionExpression<TypedPhase>> {
  const checked = node.tsonic;
  if ("role" in checked) return defect("A quoted selector has no callable creation.");
  const signature = deps.signatureOf(child.signature);
  const root = child.root;
  if (child.body !== checked.body || child.owner !== checked.definition || root.kind === "SourceFile" || root.id !== node.body?.id
    || root.parent !== node.id || signature.kind !== "call" || signature.declaration !== checked.definition
    || child.params.length !== node.parameters.nodes.length)
    return defect("A closure requires its actual separately placed callable body and headers.");
  const refusal = callableResult(deps, node, child, signature);
  if (refusal !== null) return refusal;
  const shaped = callableTypeHeader(deps, node);
  if (shaped.kind === "refused") return shaped;
  const parameters = { loc: node.parameters.loc, nodes: node.parameters.nodes.map((parameter, index) => {
    const selected = child.params[index];
    if (selected === undefined || selected.id !== parameter.id || selected.parent !== node.id)
      return defect("A closure reuses its actual typed formal occurrences.");
    return selected;
  }) };
  const common = { id: node.id, parent: node.parent, origin: node.origin, flags: node.flags, loc: node.loc,
    ...shaped.value, modifiers: modifiers(node.modifiers), parameters,
    asteriskToken: node.asteriskToken === null ? null : { ...node.asteriskToken, tsonic: null },
    tsonic: { ...value, callable: { definition: checked.definition, parameters: checked.parameters, signatures: checked.signatures,
      template: templateOf(child), attributes: checked.attributes } } };
  if (node.kind === "ArrowFunction") return { kind: "ok", diagnostics: [], value: { ...common, kind: "ArrowFunction",
    equalsGreaterThanToken: { ...node.equalsGreaterThanToken, tsonic: null }, body: root } };
  if (root.kind !== "Block") return defect("A function expression retains its actual block root.");
  return { kind: "ok", diagnostics: [], value: { ...common, kind: "FunctionExpression",
    name: node.name === null ? null : name(node.name, null), body: root } };
}

function completedInitializer<State>(deps: ElaborateDeps<State>, node: VariableDeclaration<CheckedPhase> | EnumMember<CheckedPhase> | PropertyDeclaration<CheckedPhase>,
  definition: DefId, body: TirBody | null): Expression<TypedPhase> | null {
  if (body === null) {
    if (node.initializer !== null) return defect("An authored declaration initializer requires its actual completed execution.");
    return null;
  }
  const root = body.root;
  if (!("initializer" in node.tsonic) || body.body !== node.tsonic.initializer || body.owner !== definition || root.kind === "Block" || root.kind === "SourceFile"
    || root.id !== node.initializer?.id || root.parent !== node.id || deps.signatureOf(body.signature).result !== body.completion)
    return defect("A completed initializer must retain its actual declaration, expression and execution result.");
  return root;
}

export function elaborateVariable<State>(deps: ElaborateDeps<State>, node: VariableDeclaration<CheckedPhase>,
  child: ElaborationChild | undefined, definition: DefId): Result<VariableDeclaration<TypedPhase>> | ElaborationNoResult {
  const checked = node.tsonic;
  if (node.name.kind !== "Identifier" || !("declaration" in checked) || checked.declaration.kind === "definition" && checked.declaration.definition !== definition)
    return defect("A variable requires its actual checked declaration and identifier.");
  const type = annotation(deps, node.type);
  if (type.kind === "refused") return type;
  if (checked.declaredType.kind !== "available") return defect("A module variable requires its actual checked annotation availability.");
  if (child !== undefined && "kind" in child) {
    if (child.kind === "no-result" && child.instance.body === checked.initializer) return child;
    return defect("A variable requires its own demanded initializer attempt.");
  }
  const body = checked.initializer === null ? null : child
    ?? defect("A variable requires its actual completed initializer execution.");
  const initializer = completedInitializer(deps, node, definition, body);
  const storage = checked.declaredType.value ?? body?.completion
    ?? defect("A variable without an annotation or initializer requires its actual inferred storage producer.");
  if (body !== null && body.completion !== storage)
    return defect("The completed initializer and actual variable storage disagree.");
  return { kind: "ok", diagnostics: [], value: typedVariable(node, node.name, type.value, initializer, storage) };
}

export function elaborateCatchBinding<State>(deps: ElaborateDeps<State>, node: VariableDeclaration<CheckedPhase>,
  local: HirLocal): Result<VariableDeclaration<TypedPhase>> {
  if (node.name.kind !== "Identifier" || !("initializer" in node.tsonic) || node.initializer !== null || node.tsonic.initializer !== null
    || local.role !== "catch" || local.checkerSlot.kind !== "available")
    return defect("An exception binding requires its actual checked local payload.");
  const storage = local.checkerSlot.value;
  const carrier = deps.typeOf(storage);
  if (carrier.kind !== "intrinsic" || carrier.intrinsic !== "unknown")
    return defect("An exception binding requires its selected intrinsic unknown carrier.");
  const type = annotation(deps, node.type);
  if (type.kind === "refused") return type;
  return { kind: "ok", diagnostics: [], value: typedVariable(node, node.name, type.value, null, storage) };
}

export function elaborateIterationBinding<State>(deps: ElaborateDeps<State>, node: VariableDeclaration<CheckedPhase>,
  storage: TyId): Result<VariableDeclaration<TypedPhase>> {
  if (node.name.kind !== "Identifier" || !("initializer" in node.tsonic) || node.initializer !== null || node.tsonic.initializer !== null)
    return defect("An iteration binding requires its actual named declaration without an ordinary initializer.");
  const type = annotation(deps, node.type);
  if (type.kind === "refused") return type;
  return { kind: "ok", diagnostics: [], value: typedVariable(node, node.name, type.value, null, storage) };
}

function typedVariable(node: VariableDeclaration<CheckedPhase>, identifier: Identifier<CheckedPhase>, type: TypeNode<TypedPhase> | null,
  initializer: Expression<TypedPhase> | null, storage: TyId): VariableDeclaration<TypedPhase> {
  if (!("declaration" in node.tsonic)) return defect("A named variable has its actual declaration target.");
  return { ...node, name: name(identifier, storage), type, initializer,
    exclamationToken: node.exclamationToken === null ? null : { ...node.exclamationToken, tsonic: null },
    tsonic: { declaration: node.tsonic.declaration, storage, initializer: node.tsonic.initializer } };
}

function elaborateEnum<State>(deps: ElaborateDeps<State>, node: EnumDeclaration<CheckedPhase>, children: ReadonlyMap<BodyId, ElaborationChild>,
  causes: ElaborationCause[]): EnumDeclaration<TypedPhase> | null {
  const definition = node.tsonic.definition;
  const type = internType(deps.types, { kind: "enum", definition: node.tsonic.nominal });
  const members: EnumMember<TypedPhase>[] = [];
  let blocked = false;
  if (node.tsonic.members.length !== node.members.nodes.length) return defect("An enum requires its complete checked member inventory.");
  for (let index = 0; index < node.members.nodes.length; index += 1) {
    const member = node.members.nodes[index];
    const identity = node.tsonic.members[index];
    if (member === undefined || identity === undefined) return defect("An enum requires dense checked member rows.");
    const cut = deps.cuts.syntax(member);
    if (cut !== null) { causes.push({ kind: "form", cut }); blocked = true; continue; }
    if (member.tsonic.parent !== definition
      || member.tsonic.declaration.kind !== "definition" || member.tsonic.declaration.definition !== identity
      || member.tsonic.declaredType.kind !== "available" || member.tsonic.declaredType.value !== type)
      return defect("An enum member requires its own nominal storage and declaration.");
    const execution = member.tsonic.initializer;
    const child = execution === null ? null : children.get(execution);
    if (child === undefined || child !== null && "kind" in child && child.kind === "checked")
      return defect("An authored enum initializer requires its actual demanded checked execution.");
    if (child !== null && "kind" in child) { causes.push(...child.causes); blocked = true; continue; }
    const initializer = completedInitializer(deps, member, identity, child);
    members.push({ ...member, modifiers: modifiers(member.modifiers), name: propertyName(member.name), initializer,
      postfixToken: member.postfixToken === null ? null : { ...member.postfixToken, tsonic: null },
      tsonic: { definition: identity, storage: type, initializer: execution, attributes: member.tsonic.attributes } });
  }
  return blocked ? null : { ...node, modifiers: modifiers(node.modifiers), name: name(node.name, null),
    members: { loc: node.members.loc, nodes: members }, tsonic: { definition, type, members: node.tsonic.members } };
}

type ClassCallable = ConstructorDeclaration<CheckedPhase> | MethodDeclaration<CheckedPhase>
  | GetAccessorDeclaration<CheckedPhase> | SetAccessorDeclaration<CheckedPhase>;

export function readyMemberCallable<State>(deps: ElaborateDeps<State>, node: ClassCallable, body: TirBody,
  selectedName: PropertyName<TypedPhase> | null): Result<ClassElement<TypedPhase>> {
  const selected = node.tsonic;
  const signature = deps.signatureOf(body.signature);
  const completion = node.kind === "Constructor" ? deps.typeOf(body.completion) : null;
  if (body.body !== selected.body || body.owner !== selected.definition || body.root.kind !== "Block"
    || body.root.id !== node.body?.id || body.root.parent !== node.id
    || (node.kind === "Constructor" ? signature.kind !== "construct" || completion?.kind !== "intrinsic" || completion.intrinsic !== "void"
      : signature.kind !== "call")
    || body.params.length !== node.parameters.nodes.length)
    return defect("A class callable must retain its actual separately placed body and headers.");
  if (node.kind !== "Constructor") {
    const refusal = callableResult(deps, node, body, signature);
    if (refusal !== null) return refusal;
  }
  const type = callableTypeHeader(deps, { typeParameters: node.typeParameters, type: node.type, fullSignature: node.fullSignature });
  if (type.kind === "refused") return type;
  const parameters = { loc: node.parameters.loc, nodes: node.parameters.nodes.map((parameter, index) => {
    const row = body.params[index];
    if (row === undefined || row.id !== parameter.id || row.parent !== node.id)
      return defect("A class callable must retain the original typed formal at each authored slot.");
    return row;
  }) };
  const common = { ...node, ...type.value, modifiers: modifiers(node.modifiers), parameters, body: body.root,
    asteriskToken: node.asteriskToken === null ? null : { ...node.asteriskToken, tsonic: null },
    tsonic: { definition: selected.definition, parameters: selected.parameters, signatures: selected.signatures,
      attributes: selected.attributes, template: templateOf(body) } };
  if (node.kind === "Constructor") return { kind: "ok", diagnostics: [], value: { ...common, kind: "Constructor" } };
  if (selectedName === null) return defect("An executable class callable must retain its actual completed name.");
  return { kind: "ok", diagnostics: [], value: { ...common, kind: node.kind, name: selectedName,
    postfixToken: node.postfixToken === null ? null : { ...node.postfixToken, tsonic: null } } };
}

function elaborateClass<State>(deps: ElaborateDeps<State>, node: ClassDeclaration<CheckedPhase>, children: ReadonlyMap<BodyId, ElaborationChild>,
  causes: ElaborationCause[], bindings: BindingVector, execution: BodyInstance["bindings"]["kind"],
  keyOf: ClassKeyOf, append: (diagnostics: readonly Diagnostic[]) => void): Result<ClassDeclaration<TypedPhase> | null> {
  const definition = node.tsonic.definition;
  const unit = { query: "elaborate", key: definition };
  const admit = (work: number, records = 0) => {
    const stop = admitTypePublicationStep(deps.typeWork, work, records);
    return stop === null ? null : refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
  };
  const setup = admit(1, 4);
  if (setup !== null) return setup;
  const completeName = (name: PropertyName<CheckedPhase>): PropertyName<TypedPhase> | null => {
    if (name.kind !== "ComputedPropertyName") return propertyName(name);
    const cut = deps.cuts.syntax(name);
    if (cut !== null) { causes.push({ kind: "form", cut }); return null; }
    const selected = keyOf(node, name);
    if (selected === null) return defect("A computed class name has no completed expression in its actual execution.");
    if (selected.kind === "no-result") {
      causes.push(...selected.causes);
      append(selected.diagnostics);
      return null;
    }
    return selected;
  };
  let base: TyId | null = null;
  const header = classTypeHeader(deps, node, bindings, type => { base = type; }, admit);
  if (header.kind === "refused") return header;
  const members: ClassElement<TypedPhase>[] = [];
  const firstCause = causes.length;
  const bodyAt = (id: BodyId, expected: BodyInstance["bindings"]["kind"]): TirBody | null => {
    const ready = children.get(id);
    if (ready === undefined || "kind" in ready && ready.kind === "checked")
      return defect("A class member requires its actual separately produced execution.");
    if (!("kind" in ready)) {
      if (ready.bindings.kind !== expected) return defect("A class member cannot exchange its declaration template and selected execution.");
      return ready;
    }
    causes.push(...ready.causes);
    return null;
  };
  const slots = node.members;
  for (let position = 0; position < slots.nodes.length; position += 1) {
    const paid = admit(1);
    if (paid !== null) return paid;
    const member = slots.nodes[position];
    if (member === undefined) return defect("A class must retain every authored member slot.");
    const cut = deps.cuts.syntax(member);
    if (cut !== null) { causes.push({ kind: "form", cut }); continue; }
    const retain = admit(1, 3);
    if (retain !== null) return retain;
    switch (member.kind) {
      case "PropertyDeclaration": {
        const phase = member.tsonic;
        if (phase.parent !== definition || phase.declaration.kind !== "definition" || phase.declaredType.kind !== "available")
          return defect("A class field must retain its actual checked declaration, owner and type endpoint.");
        let refusal: ReturnType<typeof admit> = null;
        const placement = checkedClassFieldPlacementOf(member, () => (refusal = admit(1)) === null);
        if (placement === null) return refusal ?? defect("Class field placement may stop only at its admission.");
        const id = phase.initializer;
        const body = id === null ? null : bodyAt(id, placement === "static" ? execution : "parametric");
        if (id !== null && body === null) continue;
        const owner = phase.declaration.definition;
        const root = completedInitializer(deps, member, owner, body);
        const storage = phase.declaredType.value ?? body?.completion;
        if (storage === undefined || body !== null && body.completion !== storage || placement === "nonexecuting" && body !== null)
          return defect("A class field must retain its actual storage and eligible initializer result.");
        const type = annotation(deps, member.type);
        if (type.kind === "refused") return type;
        const name = placement === "nonexecuting" ? propertyName(member.name) : completeName(member.name);
        if (name === null) continue;
        const inheritedField = placement === "instance" && base !== null
          ? inheritedFieldOf(deps, definition, base, owner, member.origin, unit) : undefined;
        if (typeof inheritedField === "object" && inheritedField !== null) return inheritedField;
        members.push({ ...member, modifiers: modifiers(member.modifiers), name, type: type.value, initializer: root,
          postfixToken: member.postfixToken === null ? null : { ...member.postfixToken, tsonic: null },
          tsonic: { definition: owner, storage, initializer: id, attributes: phase.attributes, placement,
            ...(inheritedField === undefined ? {} : { inheritedField }) } });
        break;
      }
      case "ClassStaticBlockDeclaration": {
        const id = member.tsonic.body;
        const body = bodyAt(id, execution);
        if (body === null) continue;
        const signature = deps.signatureOf(body.signature);
        const completion = deps.typeOf(body.completion);
        if (body.body !== id || body.owner !== member.tsonic.definition || body.root.kind !== "Block"
          || body.root.id !== member.body.id || body.root.parent !== member.id || body.params.length !== 0
          || signature.receiver !== null || signature.parameters.length !== 0 || signature.result !== body.completion
          || completion.kind !== "intrinsic" || completion.intrinsic !== "void")
          return defect("A static block requires its own parameterless placed void execution.");
        members.push({ ...member, modifiers: modifiers(member.modifiers), body: body.root, tsonic: { template: templateOf(body) } });
        break;
      }
      case "SemicolonClassElement": members.push({ ...member, tsonic: null }); break;
      case "Constructor": case "GetAccessor": case "SetAccessor": case "MethodDeclaration": case "IndexSignature": {
        const id = member.tsonic.body;
        if (member.kind === "IndexSignature" && id !== null) return defect("A class index declaration cannot name an execution.");
        const body = id === null ? null : bodyAt(id, "parametric");
        if (id !== null && body === null) continue;
        let result: Result<ClassElement<TypedPhase>>;
        if (body === null || member.kind === "IndexSignature") result = classBodylessMember(deps, member);
        else {
          const name = member.kind === "Constructor" ? null : completeName(member.name);
          if (name === null && member.kind !== "Constructor") continue;
          result = readyMemberCallable(deps, member, body, name);
        }
        if (result.kind === "refused") return result;
        members.push(result.value);
        break;
      }
    }
  }
  if (causes.length !== firstCause) return { kind: "ok", diagnostics: [], value: null };
  return { kind: "ok", diagnostics: [], value: { ...node, ...header.value, modifiers: modifiers(node.modifiers),
    name: node.name === null ? null : name(node.name, null), members: { loc: slots.loc, nodes: members } } };
}

export function isInlineModuleStatement(statement: Statement<CheckedPhase>): boolean {
  return statement.kind === "ExpressionStatement" || statement.kind === "ThrowStatement" || statement.kind === "EmptyStatement"
    || statement.kind === "VariableStatement" || statement.kind === "Block" || statement.kind === "IfStatement" || statement.kind === "LabeledStatement"
    || statement.kind === "WhileStatement" || statement.kind === "DoStatement" || statement.kind === "ForStatement" || statement.kind === "ForOfStatement"
    || statement.kind === "ForInStatement"
    || statement.kind === "SwitchStatement";
}

type ClassKeyOf = (owner: ClassDeclaration<CheckedPhase>, name: ComputedPropertyName<CheckedPhase>) =>
  ComputedPropertyName<TypedPhase> | ElaborationNoResult | null;

export function elaborateModuleSyntax<State>(deps: ElaborateDeps<State>, root: SourceFile<CheckedPhase>,
  children: ReadonlyMap<BodyId, ElaborationChild>, instance: BodyInstance,
  typing: ElaborationNoResult | { readonly kind: "ready"; readonly template: TypedBodyTemplate;
    readonly statementOf: (statement: Statement<CheckedPhase>) => Statement<TypedPhase> | ElaborationNoResult;
    readonly classKeyOf: ClassKeyOf },
): Result<TirModuleRoot> | ElaborationNoResult {
  const statements: TirModuleStatement[] = [];
  let diagnostics: [Diagnostic, ...Diagnostic[]] | null = null;
  const causes: ElaborationCause[] = typing.kind === "no-result" ? [...typing.causes] : [];
  const append = (earned: readonly Diagnostic[]): void => {
    for (const diagnostic of earned) {
      if (diagnostics === null) diagnostics = [diagnostic];
      else diagnostics.push(diagnostic);
    }
  };
  for (const statement of root.statements.nodes) {
    const cut = deps.cuts.syntax(statement);
    if (cut !== null) { causes.push({ kind: "form", cut }); continue; }
    if (isInlineModuleStatement(statement)) {
      if (typing.kind === "no-result") continue;
      const selected = typing.statementOf(statement);
      if (selected.kind === "no-result") {
        causes.push(...selected.causes);
        append(selected.diagnostics);
      } else {
        if (selected.kind === "FunctionDeclaration") return defect("An executable module statement cannot supply a callable declaration.");
        statements.push({ kind: "ready-statement", node: selected });
      }
      continue;
    }
    let selected: Result<Extract<TirModuleStatement, { kind: "ready-statement" }>["node"]>;
    switch (statement.kind) {
      case "ImportDeclaration": case "ExportDeclaration": {
        const refusal = moduleLinkRefusal(deps, statement);
        if (refusal === null) {
          statements.push({ kind: "ready-statement", node: statement.kind === "ExportDeclaration" ? elaborateExport(statement) : elaborateImport(statement) });
          continue;
        }
        selected = { kind: "refused", diagnostics: refusal };
        break;
      }
      case "FunctionDeclaration": {
        if (statement.body === null) { selected = declarationFunction(deps, statement); break; }
        const body = statement.tsonic.body;
        const child = body === null ? undefined : children.get(body);
        if (child === undefined) return defect("A module function requires its actual child attempt.");
        if ("kind" in child && child.kind === "checked") {
          if (child.body.root !== statement.body || child.body.owner !== statement.tsonic.definition)
            return defect("An unopened callable must retain its actual checked declaration and body.");
          const index = statements.length;
          const unopened = { kind: "checked-declaration", node: statement } satisfies TirModuleStatement;
          statements.push(unopened);
          const retained = child.onRequired(ready => {
            if (statements[index] !== unopened) return defect("A required callable can be attached to its actual unopened slot only once.");
            const header = callable(deps, statement, ready);
            if (header.kind === "refused") return header;
            statements[index] = { kind: "ready-callable", node: header.value };
            return { kind: "ok", diagnostics: header.diagnostics, value: undefined };
          });
          if (retained.kind === "refused") return retained;
          continue;
        }
        if ("kind" in child) {
          causes.push(...child.causes);
          continue;
        }
        const ready = callable(deps, statement, child);
        if (ready.kind === "ok") {
          statements.push({ kind: "ready-callable", node: ready.value });
          continue;
        }
        selected = ready;
        break;
      }
      case "InterfaceDeclaration": selected = declarationInterface(deps, statement); break;
      case "TypeAliasDeclaration": selected = declarationAlias(deps, statement); break;
      case "ClassDeclaration": {
        if (typing.kind !== "ready") continue;
        const result = elaborateClass(deps, statement, children, causes, typing.template.lexicalBindings, instance.bindings.kind,
          typing.classKeyOf, append);
        if (result.kind === "ok") {
          if (result.value !== null) statements.push({ kind: "ready-statement", node: result.value });
          continue;
        }
        selected = result;
        break;
      }
      case "EnumDeclaration": {
        const node = elaborateEnum(deps, statement, children, causes);
        if (node !== null) statements.push({ kind: "ready-statement", node });
        continue;
      }
      default: return defect(`not elaborated yet: module statement ${statement.kind}.`);
    }
    if (selected.kind === "refused") {
      if (typePublicationRefusalOf(deps.typeWork) !== null)
        return { kind: "refused", diagnostics: diagnostics === null ? selected.diagnostics : [...diagnostics, ...selected.diagnostics] };
      append(selected.diagnostics);
      continue;
    }
    statements.push({ kind: "ready-statement", node: selected.value });
  }
  const [cause, ...others] = causes;
  if (cause !== undefined) return { kind: "no-result", instance, causes: [cause, ...others], diagnostics: diagnostics ?? [] };
  if (diagnostics !== null) return { kind: "refused", diagnostics };
  if (typing.kind !== "ready") return defect("A complete module requires its actual ready typing.");
  return { kind: "ok", diagnostics: [], value: { ...root, statements: { ...root.statements, nodes: statements },
    endOfFileToken: { ...root.endOfFileToken, tsonic: null },
    tsonic: { module: root.origin.module, template: typing.template } } };
}
