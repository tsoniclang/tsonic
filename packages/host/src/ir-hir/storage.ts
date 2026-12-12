import type { BodyRoot, CheckedBindingKeyOf, CheckedNumericBase, CheckedImmutableInitializerOf, CheckedIterationOwnerOf, CheckedMemberKeyOf, CheckedMemberStorageOf, CheckedOptionalReferenceReturnOf, CheckedPhase, CheckedReferenceArgumentViewOf, CheckedReferenceConstructionOf, CheckedReferenceFlowOf, CheckedSourceBindingFieldOf, CheckedSourceObjectHoldingOf, CheckedSourceResultHoldingOf, CheckedSourceObjectFieldReader,
  CheckedClassBaseSourceOf, CheckedInterfaceHeritageSourcesOf, CheckedFieldKeyOf, CheckedSourceObjectFieldsOf, CheckedSourceObjectRead, CheckedSourceStorageRead, CheckedVariableStorageOf, CheckedParameterProperty, CheckedParameterPropertyPlacementOf, CheckedParameterPropertyRead,
  CallExpression, ElementAccessExpression, HirBody, HirLocal, HirNode, ParameterDeclaration, PropertyAccessExpression, PropertyName, ReadWriteRootStorageOf, TypeAliasDeclaration, TypeNode,
  VariableDeclaration, VariableDeclarationList, WritableRootStorageOf } from "./contract.js";
import type { CheckedArgumentPlacementOf, CheckedArgumentOperandOf, CheckedInterfaceFormalOf, CheckedGuardedReadOf, VisitCheckedChoice, CheckedNativeArgumentStorageOf, CheckedDeclaringClassOf, CheckedNominalReferenceHoldingOf, CheckedSourceRead, SameCheckedMemberTarget } from "./contract.js";
import type { BodyId, DefId, ItemNodeRef, LocalRef, NodeId, NodeRef, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import { encodeBodyId } from "../ids/index.js";
import type { Member, MemberKey, ReferenceArgumentField, ReferenceArgumentView, Signature, SourceObjectField, SourceObjectFieldPresence, SourceObjectHolding, TypeTerm } from "../ir-types/contract.js";
import { compareAdmittedMemberKeys, optionalValueDomainOf, visitNativeSum, compareMemberKeys, findMemberByKey, sameAdmittedMemberOrigin, visitNominalInstanceDeclarations } from "../ir-types/index.js";
import { resolveModuleBindingOn } from "./bindings.js";
import { checkedCatchClassViewOf, checkedClassTestOf, checkedReferenceClass, excludesRuntimeDeclaration, ordinaryObjectRepresentation } from "./class-source.js";

function admittedOperand(node: HirNode, admit: CheckedSourceStorageRead["admit"]): HirNode | null {
  let current = node;
  while (current.kind === "ParenthesizedExpression") {
    if (!admit(1, 0)) return null;
    current = current.expression;
  }
  return current;
}

type ObjectAlias = TypeAliasDeclaration<CheckedPhase>;
type ObjectAliasReference = Extract<TypeNode<CheckedPhase>, { readonly kind: "TypeReference" | "ImportType" }>;
type ObjectUnion = Extract<TypeNode<CheckedPhase>, { readonly kind: "UnionType" }>;
type AbsenceAnnotation = Extract<TypeNode<CheckedPhase>, { readonly kind: "LiteralType" | "UndefinedKeyword" }>;
type MappedObject = Extract<HirNode, { readonly kind: "MappedType" }>;
type ObjectAnnotation = TypeLiteral | MappedObject | ObjectUnion | AbsenceAnnotation;
type InterfaceContainer = Extract<HirNode, { readonly kind: "InterfaceDeclaration" }>;
type ClassContainer = Extract<HirNode, { readonly kind: "ClassDeclaration" }>;
type ObjectSyntax = ObjectAnnotation | InterfaceContainer | ClassContainer;
type CompleteObjectAnnotation<Value> = (syntax: ObjectSyntax, alias: ObjectAlias | null) => Value | null | undefined;
type ReadObjectCarrier = () => TypeTerm | undefined;

function absenceAnnotation(node: TypeNode<CheckedPhase>): node is AbsenceAnnotation {
  return node.kind === "UndefinedKeyword" || node.kind === "LiteralType" && node.literal.kind === "NullKeyword";
}

function isObjectAnnotation(node: TypeNode<CheckedPhase>): node is ObjectAnnotation {
  return node.kind === "TypeLiteral" || node.kind === "MappedType" || node.kind === "UnionType" || absenceAnnotation(node);
}

function completeObjectAnnotation<Value>(syntax: ObjectAnnotation, alias: ObjectAlias | null, read: CheckedSourceObjectRead,
  use: "storage" | "field", carrier: ReadObjectCarrier, complete: CompleteObjectAnnotation<Value>): Value | null | undefined {
  if (!ordinaryObjectRepresentation(syntax.tsonic.core)) return null;
  if (syntax.kind === "MappedType") {
    if (use !== "storage") return null;
    if (!read.admit(1, 0)) return undefined;
    if (carrier()?.kind !== "shape") return null;
  }
  return complete(syntax, alias);
}

function isObjectAliasReference(annotation: TypeNode<CheckedPhase>): annotation is ObjectAliasReference {
  return annotation.kind === "TypeReference" || annotation.kind === "ImportType";
}

function objectAliasOwner(annotation: ObjectAliasReference, read: CheckedSourceStorageRead): DefId | null | undefined {
  return annotation.typeArguments === null ? objectReferenceOwner(annotation, read) : null;
}

function objectReferenceOwner(annotation: ObjectAliasReference, read: CheckedSourceStorageRead): DefId | null | undefined {
  const name = annotation.kind === "TypeReference" ? annotation.typeName
    : annotation.isTypeOf || annotation.attributes !== null ? null : annotation.qualifier;
  if (name === null || name.parent !== annotation.id || name.tsonic.role !== "type-name") return null;
  const resolution = name.tsonic.resolution;
  const recorded = annotation.tsonic.referencedDefinitions;
  if (resolution.kind === "declarations")
    return resolution.definitions.length === 1 && recorded.length === 1 && recorded[0] === resolution.definitions[0]
      ? resolution.definitions[0] : null;
  if (resolution.kind !== "binding" || recorded.length !== 0) return null;
  const occurrence = resolution.occurrence;
  const reached = resolveModuleBindingOn(read, occurrence, "type", (work, records) => read.admit(work, records) ? null : occurrence);
  if (!("target" in reached)) return undefined;
  const target = reached.target;
  return target.kind === "available" && target.value.kind === "declarations" && target.value.definitions.length === 1
    ? target.value.definitions[0] : null;
}

type ObjectContainer = TypeLiteral | InterfaceContainer | ClassContainer;
type HoldingContainer = ObjectContainer | MappedObject;

function qualifiedObjectDeclaration(annotation: ObjectAliasReference, declaration: HirNode | null, definition: DefId, carrier: ReadObjectCarrier,
  read: CheckedSourceObjectRead): InterfaceContainer | ClassContainer | null | undefined {
  if (declaration?.kind !== "InterfaceDeclaration" && declaration?.kind !== "ClassDeclaration") return null;
  if (declaration.tsonic.definition !== definition || !ordinaryObjectRepresentation(annotation.tsonic.core)
    || !ordinaryObjectRepresentation(declaration.tsonic.core)) return null;
  if (!read.admit(2 + definition.length, 0)) return undefined;
  const term = carrier();
  if (term?.kind !== "declared" || term.definition !== definition || term.facet !== "instance" || term.extent !== null) return null;
  if (declaration.kind === "ClassDeclaration") {
    const excluded = excludesRuntimeDeclaration(declaration, read.admit);
    if (excluded === undefined) return undefined;
    if (excluded) return null;
  }
  return declaration;
}

function transparentAnnotation(annotation: TypeNode<CheckedPhase>, type: TyId, read: CheckedSourceStorageRead):
  TypeNode<CheckedPhase> | null | undefined {
  let current = annotation;
  for (;;) {
    if (current.tsonic.type.kind !== "available" || current.tsonic.type.value !== type) return null;
    if (current.kind !== "ParenthesizedType") return current;
    if (!ordinaryObjectRepresentation(current.tsonic.core)) return null;
    if (!read.admit(1, 0)) return undefined;
    const operand = current.type;
    if (operand.parent !== current.id) return null;
    current = operand;
  }
}

function ordinaryObjectAlias<Value>(reference: ObjectAliasReference, definition: DefId, first: HirNode | null, type: TyId, read: CheckedSourceObjectRead,
  use: "storage" | "field", carrier: ReadObjectCarrier, complete: CompleteObjectAnnotation<Value>): Value | null | undefined {
  const { itemOf, admit } = read;
  let selected = definition;
  let alias = first;
  let application = reference;
  let followed: Set<DefId> | null = null;
  let ordinaryReference: boolean | null = null;
  let checkedShape = false;
  for (;;) {
    if (alias?.kind !== "TypeAliasDeclaration" || alias.tsonic.definition !== selected || !ordinaryObjectRepresentation(alias.tsonic.core)) return null;
    const annotation = alias.type;
    if (annotation.parent !== alias.id) return null;
    const applied = application.typeArguments !== null || alias.typeParameters !== null;
    const declared = alias.tsonic.type;
    if (declared.kind !== "available" || !applied && declared.value !== type) return null;
    const target = transparentAnnotation(annotation, declared.value, read);
    if (target == null) return target;
    if ((applied || target.kind === "MappedType") && ordinaryReference === null)
      ordinaryReference = ordinaryObjectRepresentation(reference.tsonic.core);
    if (isObjectAnnotation(target)) {
      if (applied && target.kind !== "MappedType" || target.kind === "MappedType" && ordinaryReference !== true) return null;
      return completeObjectAnnotation(target, alias, read, use, carrier, complete);
    }
    if (!isObjectAliasReference(target)) return null;
    if (applied) {
      if (use !== "storage" || ordinaryReference !== true) return null;
      if (!checkedShape) {
        if (!admit(1, 0)) return undefined;
        if (carrier()?.kind !== "shape") return null;
        checkedShape = true;
      }
    } else if (!ordinaryObjectRepresentation(target.tsonic.core)) return null;
    if (!admit(1, 0)) return undefined;
    const next = use === "storage" ? objectReferenceOwner(target, read) : objectAliasOwner(target, read);
    if (next == null) return next;
    if (!admit(1 + selected.length, followed === null ? 2 : 1)) return undefined;
    (followed ??= new Set()).add(selected);
    if (!admit(6 + next.length, 0)) return undefined;
    if (followed.has(next)) return null;
    selected = next;
    alias = itemOf(next);
    if (alias?.kind === "ClassDeclaration" || alias?.kind === "InterfaceDeclaration") {
      const qualified = qualifiedObjectDeclaration(target, alias, selected, carrier, read);
      return qualified == null ? qualified : complete(qualified, null);
    }
    application = target;
  }
}

function objectAnnotation<Value>(annotation: TypeNode<CheckedPhase> | null, type: TyId, read: CheckedSourceObjectRead,
  use: "storage" | "field", carrier: ReadObjectCarrier, complete: CompleteObjectAnnotation<Value>): Value | null | undefined {
  if (annotation === null) return null;
  const target = transparentAnnotation(annotation, type, read);
  if (target == null) return target;
  if (isObjectAnnotation(target))
    return completeObjectAnnotation(target, null, read, use, carrier, complete);
  if (!isObjectAliasReference(target)) return null;
  if (use === "field" && !read.admit(1, 0)) return undefined;
  const applied = target.typeArguments !== null;
  if (use === "field" && applied) return null;
  if (applied && !read.admit(1, 0)) return undefined;
  const definition = objectReferenceOwner(target, read);
  if (definition == null) return definition;
  if (use === "field" && !read.admit(6 + definition.length, 0)) return undefined;
  const declaration = read.itemOf(definition);
  if (declaration?.kind === "InterfaceDeclaration" || declaration?.kind === "ClassDeclaration") {
    const qualified = qualifiedObjectDeclaration(target, declaration, definition, carrier, read);
    return qualified == null ? qualified : complete(qualified, null);
  }
  return ordinaryObjectAlias(target, definition, declaration, type, read, use, carrier, complete);
}

function captureStorage(body: HirBody, local: HirLocal, type: TyId, read: CheckedSourceStorageRead):
  { readonly body: HirBody; readonly slot: HirLocal } | null {
  if (!read.admit(1, 0)) return null;
  const source = local.capturedFrom;
  if (source === null || source.body === body.body || local.declaration.kind !== "item") return null;
  let captured = false;
  for (let index = 0; index < body.captures.length; index += 1) {
    if (!read.admit(1, 0)) return null;
    const offered = body.captures[index];
    if (offered === undefined || !read.admit(2 + offered.body.length, 0)) return null;
    if (offered.body === source.body && offered.local === source.local) {
      captured = true;
      break;
    }
  }
  if (!captured || !read.admit(4 + source.body.length, 0)) return null;
  const outer = read.bodyOf(source.body);
  if (outer?.body !== source.body) return null;
  const slot = outer.locals[source.local];
  return slot?.id === source.local && slot.checkerSlot.kind === "available"
    && slot.checkerSlot.value === type && slot.declaration.kind === "item"
    && slot.declaration.value.owner === local.declaration.value.owner
    && slot.declaration.value.node === local.declaration.value.node && read.admit(0, 1) ? { body: outer, slot } : null;
}

interface SavedHolding<Proof> {
  readonly sourceBody: HirBody;
  readonly access: Access;
  readonly before: LocalRef | null;
  readonly resumeHolding: (field: CheckedField) => HoldingProof<Proof>;
}

interface InferredInputOwner {
  readonly target: LocalRef;
  readonly initializer: HirNode;
  readonly placed: HirBody;
}

type HoldingProof<Proof> = Proof | SavedHolding<Proof> | null;

function authoredResultAnnotation(declaration: HirNode | null, identity: DefId, signature: SigId | null,
  offeredBody: BodyId | null, role: "api-body" | "api-signature", read: CheckedSourceObjectRead): TypeNode<CheckedPhase> | null | undefined {
  if (declaration?.kind === "PropertySignature" || declaration?.kind === "PropertyDeclaration") {
    if (role !== "api-signature" || offeredBody !== null || signature === null || !read.admit(3, 0)) return null;
    const target = declaration.tsonic.declaration;
    if (target.kind !== "definition" || target.definition !== identity || !ordinaryObjectRepresentation(declaration.tsonic.core)) return null;
    const annotation = declaration.type;
    return annotation === null || annotation.parent !== declaration.id ? null : annotation;
  }
  if (declaration?.kind !== "FunctionDeclaration" && declaration?.kind !== "MethodDeclaration"
    && declaration?.kind !== "MethodSignature" && declaration?.kind !== "GetAccessor") return null;
  const details = declaration.tsonic;
  if (details.definition !== identity) return null;
  const body = details.body;
  if ((role === "api-body") !== (body !== null) || offeredBody !== null && body !== offeredBody || !ordinaryObjectRepresentation(details.core)) return null;
  const endpoints = details.signatures;
  if (endpoints.length !== 1 || !read.admit(1, 0)) return null;
  const actual = endpoints[0];
  if (actual?.role !== role || actual.declaration !== identity || actual.body !== body
    || signature !== null && actual.signature !== signature || !read.admit(1, 0)) return null;
  if (offeredBody === null && role === "api-body") {
    if (declaration.kind !== "FunctionDeclaration" || !read.admit(3, 0) || declaration.asteriskToken !== null || declaration.typeParameters !== null) return null;
    const modifiers = declaration.modifiers?.nodes;
    if (modifiers !== undefined) for (let position = 0; position < modifiers.length; position += 1) {
      if (!read.admit(1, 0)) return null;
      const modifier = modifiers[position];
      if (modifier === undefined || modifier.parent !== declaration.id || modifier.kind === "AsyncKeyword"
        || modifier.kind === "DeclareKeyword") return null;
    }
  }
  const annotation = declaration.type;
  return annotation === null ? undefined : annotation.parent !== declaration.id ? null : annotation;
}

function checkedCallResultAnnotation(call: CallExpression<CheckedPhase>, placed: HirBody, type: TyId,
  read: CheckedSourceObjectRead): TypeNode<CheckedPhase> | null {
  const { admit } = read;
  if (!admit(3 + placed.body.length, 0) || read.nodeOf({ kind: "body", value: { body: placed.body, node: call.id } }) !== call) return null;
  const payload = call.tsonic;
  if (!ordinaryObjectRepresentation(payload.core)) return null;
  const result = payload.views.read;
  if (result.kind !== "available" || result.value !== type) return null;
  const applied = payload.application;
  if (applied.kind !== "available") return null;
  const application = applied.value;
  if (application.kind !== "call" || application.receiver !== null || application.typeArguments.length !== 0) return null;
  const sourceList = application.candidates;
  const resolved = application.resolvedSignature;
  if (sourceList.kind !== "available" || resolved.kind !== "available") return null;
  const resolvedId = resolved.value;
  if (resolvedId === null) return null;
  const offers = application.authoredOffers;
  if (offers === null || offers.selected !== 0) return null;
  const declarations = offers.declarations;
  if (declarations.length !== 1 || !admit(2, 0)) return null;
  const offer = declarations[0];
  const listId = sourceList.value;
  const list = placed.candidateLists[listId];
  if (offer === undefined || list?.id !== listId) return null;
  const offeredSignature = offer.signature;
  if (offeredSignature !== resolvedId) return null;
  const candidates = list.candidates;
  const definition = offer.declaration;
  if (candidates.length !== 1 || !admit(1 + definition.length, 0)) return null;
  const candidate = candidates[0];
  if (candidate?.ordinal !== 0 || candidate.declaration !== definition) return null;
  const signature = candidate.appliedSignature;
  if (signature.kind !== "available" || signature.value !== offeredSignature) return null;
  const failure = candidate.conditionalFailure;
  if (failure.kind !== "available" || failure.value !== null) return null;
  const bound = candidate.bindings;
  if (bound.kind !== "available") return null;
  const bindings = bound.value;
  if (!admit(4, 0) || bindings.classBindings.length !== 0 || bindings.methodBindings.length !== 0
    || bindings.capturedBindings.length !== 0 || bindings.selfBindings.length !== 0 || !admit(1, 0)) return null;
  const callee = admittedOperand(call.expression, admit);
  if (callee?.kind !== "Identifier" || callee.tsonic.role !== "value") return null;
  const resolution = callee.tsonic.resolution;
  let definitions: readonly DefId[];
  if (resolution.kind === "declarations") definitions = resolution.definitions;
  else if (resolution.kind === "binding") {
    const occurrence = resolution.occurrence;
    const reached = resolveModuleBindingOn(read, occurrence, "value", (work, records) => admit(work, records) ? null : occurrence);
    if (!("target" in reached) || reached.target.kind !== "available" || reached.target.value.kind !== "declarations") return null;
    definitions = reached.target.value.definitions;
  } else return null;
  if (definitions.length !== 1 || !admit(1 + definition.length, 0) || definitions[0] !== definition) return null;
  return authoredResultAnnotation(read.itemOf(definition), definition, offeredSignature, null, "api-body", read) ?? null;
}

function qualifySourceAllocation<Value>(expression: Extract<HirNode, { readonly kind: "NewExpression" }>,
  expected: TyId | null, read: CheckedSourceObjectRead, accept: (definition: DefId, declaration: ClassContainer, type: TyId) => Value): Value | null {
  if (!read.admit(2, 0)) return null;
  const payload = expression.tsonic;
  const fact = payload.application;
  const result = payload.views.read;
  const application = fact.kind === "available" ? fact.value : null;
  const selection = application?.kind === "construct" ? application.selection : null;
  if (selection === null) return null;
  const type = selection.instance;
  if (expected !== null && expected !== type || result.kind !== "available" || result.value !== type
    || !ordinaryObjectRepresentation(payload.core)) return null;
  const target = selection.targetClass;
  if (!read.admit(2 + target.owner.length, 0)) return null;
  const term = read.typeOf(type);
  if (term?.kind !== "declared" || term.definition !== target.owner || term.facet !== "instance" || term.extent !== null) return null;
  const owner = read.itemOf(target.owner);
  return owner?.kind === "ClassDeclaration" && owner.id === target.node && owner.tsonic.definition === target.owner
    && checkedReferenceClass(owner, read.admit)
    ? accept(target.owner, owner, type) : null;
}

function formalObjectAnnotation(body: HirBody, local: HirLocal, type: TyId, read: CheckedSourceRead): TypeNode<CheckedPhase> | null {
  if (local.role !== "parameter" || local.declaration.kind !== "item") return null;
  const formal = read.nodeOf(local.declaration);
  if (formal?.kind !== "Parameter" || formal.id !== local.declaration.value.node || formal.tsonic.parent !== body.owner
    || formal.tsonic.declaration.kind !== "local"
    || formal.tsonic.declaration.local.body !== body.body || formal.tsonic.declaration.local.local !== local.id
    || formal.dotDotDotToken !== null || formal.tsonic.declaredType.kind !== "available" || formal.tsonic.declaredType.value !== type) return null;
  let first = 0;
  let end = Math.min(body.params.length, local.id + 1);
  while (first < end) {
    if (!read.admit(1, 0)) return null;
    const middle = first + Math.floor((end - first) / 2);
    const parameter = body.params[middle];
    if (parameter === undefined) return null;
    if (parameter.local < local.id) first = middle + 1;
    else if (parameter.local > local.id) end = middle;
    else {
      if (parameter.passing !== "by-value" || parameter.declaration !== local.declaration.value.owner) return null;
      const annotation = formal.type;
      return annotation?.parent === formal.id ? annotation : null;
    }
  }
  return null;
}

export const checkedInterfaceFormalOf: CheckedInterfaceFormalOf = (body, local, storage, read, admitsAppliedStorage) => {
  if (!read.admit(3, 0) || local.body !== body.body) return false;
  const row = body.locals[local.local];
  if (row?.id !== local.local || row.checkerSlot.kind !== "available") return false;
  const original = row.checkerSlot.value;
  const annotation = formalObjectAnnotation(body, row, original, read);
  if (annotation === null || !read.admit(2, 0) || !ordinaryObjectRepresentation(annotation.tsonic.core)) return false;
  const term = read.typeOf(original);
  return term !== undefined && visitNominalInstanceDeclarations<never>(term, work => read.admit(work, 0) ? null : false, owner => {
    const declaration = read.itemOf(owner);
    if (declaration?.kind !== "InterfaceDeclaration") return false;
    const actual = declaration.tsonic.definition;
    return read.admit(actual.length, 0) && actual === owner && ordinaryObjectRepresentation(declaration.tsonic.core);
  }) && (original === storage || admitsAppliedStorage(term));
};

function sourceObjectHolding<Proof>(accept: (holding: SourceObjectHolding, container: HoldingContainer, presence: SourceObjectFieldPresence | null) => Proof | null,
  body: HirBody, local: LocalRef, read: CheckedSourceObjectRead, before: LocalRef | null = null, subject: HirNode | null = null): HoldingProof<Proof> {
  let initial: HirLocal | undefined;
  if (local.body === body.body) {
    const own = body.locals[local.local];
    if (own?.id !== local.local) return null;
    initial = own;
  } else {
    for (let index = 0; index < body.locals.length; index += 1) {
      if (!read.admit(1, 0)) return null;
      const candidate = body.locals[index];
      if (candidate?.id !== index) return null;
      if (candidate.role !== "capture" || candidate.capturedFrom === null) continue;
      const source = candidate.capturedFrom;
      if (!read.admit(2 + source.body.length, 0)) return null;
      if (source.body !== local.body || source.local !== local.local) continue;
      if (initial !== undefined) return null;
      initial = candidate;
    }
  }
  if (initial?.checkerSlot.kind !== "available") return null;
  if (before !== null) {
    if (!read.admit(1, 0) || local.body === before.body && local.local >= before.local) return null;
    const source = initial.capturedFrom;
    if (source?.body === before.body && source.local >= before.local) return null;
  }
  if (initial.role === "catch") {
    if (subject === null || before !== null) return null;
    const view = checkedCatchClassViewOf(body, subject, read);
    if (view === null || view.local.body !== local.body || view.local.local !== local.local
      || !read.admit(1 + view.target.owner.length, 1)) return null;
    const owner = read.itemOf(view.target.owner);
    return owner?.kind === "ClassDeclaration" && owner.tsonic.definition === view.target.owner && owner.id === view.target.node
      ? accept({ kind: "local", local, declaration: view.target.owner, receiver: view.result }, owner, null) : null;
  }
  const { nodeOf, admit } = read;
  const type = initial.checkerSlot.value;
  if (subject?.kind === "Identifier" && subject.tsonic.role === "value" && subject.tsonic.guards !== undefined) {
    const view = checkedGuardedReadOf(body, subject, type, read);
    if (view !== null && admit(1, 0)) {
      const target = read.typeOf(view.result);
      if (target?.kind === "declared" && target.facet === "instance" && target.extent === null) {
        if (!admit(2 + target.definition.length, 0)) return null;
        const owner = read.itemOf(target.definition);
        return owner?.kind === "ClassDeclaration" && owner.tsonic.definition === target.definition
          && checkedReferenceClass(owner, admit) && admit(1, 1)
          ? accept({ kind: "local", local, declaration: target.definition, receiver: view.result }, owner, null) : null;
      }
    }
  }
  let inputs: { readonly source: NodeId; readonly body: HirBody; readonly held: InferredInputOwner }[] | null = null;
  let reached: Set<HirLocal> | null = null;
  let captured: Set<HirLocal> | null = null;
  let alias: DefId | null = null;
  let container: HoldingContainer | null = null;
  let presence: SourceObjectFieldPresence | null = null;
  let current = initial.id;
  let currentBody = body;
  let localRow = initial;
  const retain = (actual: DefId, actualContainer: HoldingContainer | null, optional: SourceObjectFieldPresence | null): boolean => {
    alias ??= actual;
    if (alias !== actual) return false;
    if (actualContainer !== null) {
      if (container !== null && (presence?.storage !== optional?.storage || presence?.present !== optional?.present)) return false;
      container ??= actualContainer;
      if (container !== actualContainer) return false;
      presence = optional;
    }
    reached?.add(localRow);
    return true;
  };
  const advance = (saved: CheckedField | null): HoldingProof<Proof> => {
    if (saved !== null) {
      const value = saved.value;
      if (value === null) return null;
      const optional = value.presence?.storage === type ? value.presence : null;
      if (optional === null && value.type !== type || !retain(fieldMemberOwner(value, saved.proof.field), value.container, optional)) return null;
    }
    for (;;) {
      let actual: DefId | null = null;
      let annotation: TypeNode<CheckedPhase> | null = null;
      while (saved === null) {
        if (reached?.has(localRow)) break;
        if (localRow.declaration.kind !== "item") return null;
        if (localRow.role === "capture") {
          if (captured?.has(localRow) || !admit(1, captured === null ? 2 : 1)) return null;
          const outer = captureStorage(currentBody, localRow, type, read);
          if (outer === null || before !== null && outer.body.body === before.body && outer.slot.id >= before.local) return null;
          (captured ??= new Set()).add(localRow);
          current = outer.slot.id;
          currentBody = outer.body;
          localRow = outer.slot;
          continue;
        }
        if (localRow.role === "parameter") {
          annotation = formalObjectAnnotation(currentBody, localRow, type, read);
          if (annotation === null) return null;
          actual = localRow.declaration.value.owner;
          break;
        }
        if (localRow.role !== "binding" || !admit(1, 0)) return null;
        const declaration = nodeOf(localRow.declaration);
        if (declaration?.kind !== "VariableDeclaration" || declaration.id !== localRow.declaration.value.node
          || !("declaration" in declaration.tsonic) || declaration.origin.module !== currentBody.root.origin.module
          || declaration.tsonic.declaration.kind !== "local" || declaration.tsonic.declaration.local.body !== currentBody.body
          || declaration.tsonic.declaration.local.local !== current || checkedVariableStorageOf(declaration) !== type) return null;
        if (declaration.type !== null) {
          if (declaration.type.parent !== declaration.id) return null;
          annotation = declaration.type;
          actual = localRow.declaration.value.owner;
          break;
        }
        const root = declaration.initializer;
        const initializerBody = declaration.tsonic.initializer;
        if (root === null || initializerBody === null) return null;
        if (localRow.mutable) {
          const bound = declaration.tsonic.inferredTypeBound;
          if (bound?.kind !== "available" || typeof bound.value === "number" || bound.value.sources === null
            || bound.value.sources.length === 0) return null;
          actual = bound.value.owner;
          if (alias !== null && alias !== actual) return null;
          const initializer = admittedOperand(root, admit);
          if (initializer === null || root.parent !== declaration.id || !admit(1 + initializerBody.length, 1)) return null;
          const placed = read.bodyOf(initializerBody);
          if (placed?.body !== initializerBody || placed.root !== root || placed.owner !== localRow.declaration.value.owner) return null;
          const held: InferredInputOwner = { target: declaration.tsonic.declaration.local, initializer, placed };
          reached ??= new Set<HirLocal>();
          inputs ??= [];
          for (let index = 0; index < bound.value.sources.length; index += 1) {
            if (!admit(1, 1)) return null;
            const source = bound.value.sources[index];
            if (source === undefined) return null;
            inputs.push({ source, body: currentBody, held });
          }
          break;
        }
        const initializer = admittedOperand(root, admit);
        if (initializer?.kind === "CallExpression") {
          if (!admit(1 + initializerBody.length, 0) || root.parent !== declaration.id) return null;
          const placed = read.bodyOf(initializerBody);
          if (placed?.body !== initializerBody || placed.owner !== localRow.declaration.value.owner || placed.root !== root) return null;
          annotation = checkedCallResultAnnotation(initializer, placed, type, read);
          if (annotation === null) return null;
          actual = localRow.declaration.value.owner;
          break;
        }
        if (initializer?.kind === "NewExpression") {
          if (root.parent !== declaration.id || !admit(1 + initializerBody.length, 0)) return null;
          const placed = read.bodyOf(initializerBody);
          if (placed?.body !== initializerBody || placed.owner !== localRow.declaration.value.owner || placed.root !== root
            || !qualifySourceAllocation(initializer, type, read, (definition, owner) => retain(definition, owner, null))) return null;
          break;
        }
        if (initializer?.kind === "PropertyAccessExpression") {
          if (initializer.tsonic.role !== "value" || initializer.tsonic.value.views.read.kind !== "available" ||
            initializer.tsonic.value.views.read.value !== type || root.parent !== declaration.id ||
            !admit(1 + initializerBody.length, 0)) return null;
          const placed = read.bodyOf(initializerBody);
          if (placed?.body !== initializerBody || placed.owner !== localRow.declaration.value.owner || placed.root !== root ||
            !admit(1, 2)) return null;
          return { sourceBody: placed, access: initializer, before: declaration.tsonic.declaration.local, resumeHolding: advance };
        }
        if (initializer?.kind !== "Identifier" || initializer.tsonic.role !== "value" || initializer.tsonic.resolution.kind !== "local"
          || initializer.tsonic.resolution.local.body !== currentBody.body || initializer.tsonic.resolution.local.local >= current
          || initializer.tsonic.value.views.read.kind !== "available" || initializer.tsonic.value.views.read.value !== type) return null;
        current = initializer.tsonic.resolution.local.local;
        if (!admit(1, 0)) return null;
        const next = currentBody.locals[current];
        if (next?.id !== current || next.checkerSlot.kind !== "available" || next.checkerSlot.value !== type) return null;
        localRow = next;
      }
      if (actual !== null) {
        const owner = actual;
        const retained = annotation === null ? retain(owner, null, null)
          : objectAnnotation(annotation, type, read, "storage", () => read.typeOf(type), (syntax, selectedAlias) => {
            if (syntax.kind === "InterfaceDeclaration" || syntax.kind === "ClassDeclaration") return retain(syntax.tsonic.definition, syntax, null);
            if (syntax.kind === "TypeLiteral" || syntax.kind === "MappedType") return retain(selectedAlias?.tsonic.definition ?? owner, syntax, null);
            if (syntax.kind !== "UnionType") return null;
            if (!admit(1, 0)) return undefined;
            const value = optionalObjectValue(syntax, selectedAlias, type, read, "storage", holdingContainer);
            if (value == null) return value;
            const definition = value.container.kind === "TypeLiteral" || value.container.kind === "MappedType" ? value.alias?.tsonic.definition ?? owner : value.container.tsonic.definition;
            return retain(definition, value.container, value.presence);
          });
        if (retained !== true) return null;
      }
      saved = null;
      if (inputs === null || inputs.length === 0) break;
      if (!admit(1, 0)) return null;
      const incoming = inputs.pop();
      if (incoming === undefined) return null;
      const { initializer, placed, target } = incoming.held;
      const sourceBody = incoming.source === initializer.id ? placed : incoming.body;
      if (!admit(1 + sourceBody.body.length, 1)) return null;
      const value = nodeOf({ kind: "body", value: { body: sourceBody.body, node: incoming.source } });
      if (value?.id !== incoming.source || (sourceBody === placed && value !== initializer)
        || (value.kind !== "Identifier" && value.kind !== "PropertyAccessExpression")
        || value.tsonic.role !== "value" || value.tsonic.value.views.read.kind !== "available"
        || value.tsonic.value.views.read.value !== type) return null;
      if (value.kind === "PropertyAccessExpression") {
        if (!admit(1, 2)) return null;
        return { sourceBody, access: value, before: sourceBody === placed ? target : null, resumeHolding: advance };
      }
      if (value.tsonic.resolution.kind !== "local" || value.tsonic.resolution.local.body !== incoming.body.body) return null;
      current = value.tsonic.resolution.local.local;
      currentBody = incoming.body;
      captured = null;
      const next = currentBody.locals[current];
      if (next?.id !== current || next.checkerSlot.kind !== "available" || next.checkerSlot.value !== type) return null;
      localRow = next;
    }
    return alias === null || container === null ? null : accept({ kind: "local", local, declaration: alias, receiver: type }, container, presence);
  };
  return advance(null);
}

export const checkedSourceObjectHoldingOf: CheckedSourceObjectHoldingOf = (body, local, storage, read) =>
  settleHolding(sourceObjectHolding((holding, _container, presence): "reference" | "reference-optional" | null =>
    holding.receiver !== storage ? null : presence === null ? "reference" : "reference-optional", body, local, read), read);

export const checkedNominalReferenceHoldingOf: CheckedNominalReferenceHoldingOf = (result, read) => {
  if (!read.admit(1, 0)) return null;
  const carrier = read.typeOf(result);
  const optional = carrier?.kind === "optional";
  if (optional && !read.admit(1, 0)) return null;
  const present = optional ? read.typeOf(carrier.value) : carrier;
  const parts = present?.kind === "intersection" ? present.members : null;
  const count = parts?.length ?? 1;
  if (count === 0) return null;
  for (let position = 0; position < count; ++position) {
    if (parts !== null && !read.admit(2, 0)) return null;
    const id = parts?.[position];
    const term = id === undefined ? present : read.typeOf(id);
    if (term?.kind !== "declared" || term.facet !== "instance" || term.extent !== null
      || !read.admit(2 + term.definition.length, 0)) return null;
    const owner = read.itemOf(term.definition);
    if (owner?.kind !== "InterfaceDeclaration" && (parts !== null || owner?.kind !== "ClassDeclaration")
      || owner.tsonic.definition !== term.definition) return null;
    if (owner.kind === "InterfaceDeclaration" ? !ordinaryObjectRepresentation(owner.tsonic.core)
      : !checkedReferenceClass(owner, read.admit)) return null;
  }
  return optional ? "reference-optional" : "reference";
};

export const checkedSourceResultHoldingOf: CheckedSourceResultHoldingOf = (declaration, endpoint, result, read) => {
  if (!read.admit(1, 0) || endpoint.role === "advertised") return null;
  const body = endpoint.body;
  if ((endpoint.role === "api-body") !== (body !== null)) return null;
  const annotation = authoredResultAnnotation(declaration, endpoint.declaration, endpoint.signature, body, endpoint.role, read);
  if (annotation === null) return null;
  if (annotation === undefined) return endpoint.role === "api-body" && declaration.kind === "FunctionDeclaration"
    ? checkedNominalReferenceHoldingOf(result, read) : null;
  if (declaration.kind === "PropertySignature" || declaration.kind === "PropertyDeclaration") {
    if (!read.admit(1, 0)) return null;
    const marker = declaration.postfixToken;
    const authored = annotation.tsonic.type;
    if (marker?.kind === "QuestionToken") {
      if (marker.parent !== declaration.id || authored.kind !== "available" || !read.admit(1, 0)) return null;
      const applied = read.typeOf(result);
      if (applied?.kind === "optional" && applied.value === authored.value)
        return referenceResultStorage(annotation, applied.value, read) === "reference" ? "reference-optional" : null;
    }
  }
  const storage = referenceResultStorage(annotation, result, read);
  return storage == null ? null : storage === "reference" ? storage : "reference-optional";
};

function referenceResultStorage(annotation: TypeNode<CheckedPhase> | null, result: TyId, read: CheckedSourceObjectRead):
  "reference" | SourceObjectFieldPresence | null | undefined {
  return objectAnnotation(annotation, result, read, "storage", () => read.typeOf(result), (syntax, alias) => {
    if (holdingContainer(syntax) !== null) return "reference";
    if (syntax.kind !== "UnionType" || !read.admit(1, 0)) return null;
    const value = optionalObjectValue(syntax, alias, result, read, "storage", holdingContainer);
    return value == null ? value : value.presence;
  });
}

function placedAnnotation(body: HirBody, value: HirNode, role: "initialization" | "return",
  to: TyId, read: CheckedSourceObjectRead): TypeNode<CheckedPhase> | null {
  const { body: bodyId, owner } = body;
  const parent = value.parent;
  if (parent === null || !read.admit(1, 0)) return null;
  if (role === "initialization") {
    const declaration = read.itemOf(owner);
    if (declaration?.kind !== "VariableDeclaration" || declaration.id !== parent || declaration.initializer !== value
      || body.root !== value || !("declaration" in declaration.tsonic) || declaration.tsonic.initializer !== bodyId
      || checkedVariableStorageOf(declaration) !== to) return null;
    const type = declaration.type;
    return type?.parent === parent ? type : null;
  }
  const statement = read.nodeOf({ kind: "body", value: { body: bodyId, node: parent } });
  return returnedAnnotation(body, statement, value, read);
}

function returnedAnnotation(body: HirBody, statement: HirNode | null, value: HirNode, read: CheckedSourceObjectRead): TypeNode<CheckedPhase> | null {
  if (statement?.kind !== "ReturnStatement" || statement.expression !== value || !read.admit(1, 0)) return null;
  const declaration = read.itemOf(body.owner);
  return authoredResultAnnotation(declaration, body.owner, null, body.body, "api-body", read) ?? null;
}

function flowAnnotation(body: HirBody, value: HirNode, role: "initialization" | "return",
  annotation: ItemNodeRef, to: TyId, read: CheckedSourceObjectRead): TypeNode<CheckedPhase> | null {
  if (!read.admit(1, 0)) return null;
  const { body: bodyId, owner } = body;
  const offered = annotation.owner;
  if (!read.admit(3 + bodyId.length + owner.length + offered.length, 0) || offered !== owner) return null;
  const declared = placedAnnotation(body, value, role, to, read);
  return declared?.id === annotation.node ? declared : null;
}

function argumentConstructionAnnotation(call: CallExpression<CheckedPhase>, literal: HirNode, to: TyId,
  read: CheckedSourceObjectRead, signatureOf: (signature: SigId) => Signature): TypeNode<CheckedPhase> | null {
  if (!read.admit(2, 0)) return null;
  const list = call.arguments;
  if (list === null || "kind" in list) return null;
  const selection = call.tsonic.application;
  if (selection.kind !== "available" || selection.value?.kind !== "call") return null;
  const { arguments: slots, resolvedSignature } = selection.value;
  if (resolvedSignature.kind !== "available" || resolvedSignature.value === null || !read.admit(2, 0)) return null;
  const authored = list.nodes;
  if (authored.length !== slots.length) return null;
  for (let index = 0; index < slots.length; index += 1) {
    if (!read.admit(2, 0)) return null;
    const slot = slots[index];
    const written = authored[index];
    if (slot?.kind !== "value" || written?.id !== slot.expression || written.parent !== call.id) return null;
    if (written !== literal) continue;
    if (!read.admit(2, 0)) return null;
    const signature = signatureOf(resolvedSignature.value);
    const formal = signature.parameters[index];
    if (signature.kind !== "call" || signature.declaration === null || formal?.kind !== "required"
      || formal.declaration === null || formal.passing !== "by-value" || formal.type !== to
      || !read.admit(3 + signature.declaration.length + formal.declaration.length, 0)) return null;
    const header = read.itemOf(formal.declaration);
    if (header?.kind !== "Parameter" || header.tsonic.parent !== signature.declaration || header.dotDotDotToken !== null
      || header.tsonic.declaredType.kind !== "available" || header.tsonic.declaredType.value !== to) return null;
    const annotation = header.type;
    return annotation?.parent === header.id ? annotation : null;
  }
  return null;
}

export const checkedReferenceConstructionOf: CheckedReferenceConstructionOf = (body, literal, to, read, signatureOf) => {
  if (!read.admit(3, 0) || literal.tsonic.role !== "value") return false;
  const context = literal.tsonic.value.views.contextual;
  if (context.kind !== "available" || context.value !== to || !read.admit(body.body.length + body.owner.length, 0)) return false;
  if (body.root === literal) {
    const declared = placedAnnotation(body, literal, "initialization", to, read);
    return declared !== null && referenceResultStorage(declared, to, read) === "reference";
  }
  const parent = literal.parent;
  if (parent === null || !read.admit(1, 0)) return false;
  const owner = read.nodeOf({ kind: "body", value: { body: body.body, node: parent } });
  const declared = owner?.kind === "CallExpression" ? argumentConstructionAnnotation(owner, literal, to, read, signatureOf)
    : returnedAnnotation(body, owner, literal, read);
  return declared !== null && referenceResultStorage(declared, to, read) === "reference";
};

export const checkedReferenceFlowOf: CheckedReferenceFlowOf = (body, value, role, annotation, from, to, read) => {
  const declared = flowAnnotation(body, value, role, annotation, to, read);
  if (declared === null || referenceResultStorage(declared, to, read) !== "reference" || !read.admit(1, 0)) return false;
  const operand = admittedOperand(value, read.admit);
  if (operand?.kind !== "Identifier" || operand.tsonic.role !== "value" || operand.tsonic.resolution.kind !== "local"
    || operand.tsonic.value.views.read.kind !== "available" || operand.tsonic.value.views.read.value !== from) return false;
  return checkedSourceObjectHoldingOf(body, operand.tsonic.resolution.local, from, read) === "reference";
};

export const checkedOptionalReferenceReturnOf: CheckedOptionalReferenceReturnOf = (body, value, annotation, from, to, read) => {
  const declared = flowAnnotation(body, value, "return", annotation, to, read);
  if (declared === null || referenceResultStorage(declared, to, read) !== "reference" || !read.admit(1, 0)) return null;
  let operand = admittedOperand(value, read.admit);
  while (operand?.kind === "NonNullExpression") {
    if (!read.admit(1, 0)) return null;
    operand = admittedOperand(operand.expression, read.admit);
  }
  if (operand === null || !read.admit(1, 3)) return null;
  const presence = checkedSourceObjectFieldsOf(body, read).presence(operand);
  return presence?.storage === from && presence.present === to ? presence : null;
};

type InstanceProperty = Extract<HirNode, { readonly kind: "PropertyDeclaration" }>;
type Property = Extract<HirNode, { readonly kind: "PropertySignature" }> | InstanceProperty;
type SourceField = Property | CheckedParameterProperty;
type TypeLiteral = Extract<HirNode, { readonly kind: "TypeLiteral" }>;
type Access = PropertyAccessExpression<CheckedPhase> | ElementAccessExpression<CheckedPhase>;

interface FieldValue {
  readonly type: TyId;
  readonly container: ObjectContainer;
  readonly alias: ObjectAlias | null;
  readonly presence: SourceObjectFieldPresence | null;
}

function storageContainer(syntax: ObjectSyntax): ObjectContainer | null {
  return syntax.kind === "TypeLiteral" || syntax.kind === "ClassDeclaration" || syntax.kind === "InterfaceDeclaration" ? syntax : null;
}

function holdingContainer(syntax: ObjectSyntax): HoldingContainer | null {
  return syntax.kind === "MappedType" ? syntax : storageContainer(syntax);
}

function fieldValue(property: SourceField, read: CheckedSourceObjectRead): FieldValue | null | undefined {
  const { typeOf, admit } = read;
  if (!admit(1, 0)) return undefined;
  const annotation = property.type;
  const declared = property.tsonic.declaredType;
  if (annotation === null || annotation.parent !== property.id || declared.kind !== "available" || declared.value === null
    || annotation.tsonic.type.kind !== "available") return null;
  const type = annotation.tsonic.type.value;
  const implicit = type !== declared.value;
  if (implicit) {
    if (property.kind !== "PropertyDeclaration" || property.postfixToken?.kind !== "QuestionToken") return null;
    if (!admit(1, 0)) return undefined;
    const physical = typeOf(declared.value);
    if (physical?.kind !== "optional" || physical.value !== type) return null;
  }
  const fieldStorage = declared.value;
  let storage: TypeTerm | undefined;
  if (annotation.kind !== "UnionType") {
    if (annotation.kind !== "TypeLiteral" && annotation.kind !== "ParenthesizedType" && !isObjectAliasReference(annotation)) return null;
    storage = typeOf(type);
    if (storage?.kind !== "shape" && storage?.kind !== "declared" && storage?.kind !== "optional") return null;
    if (!admit(1, 0)) return undefined;
  }
  return objectAnnotation(annotation, type, read, "field", () => storage, (syntax, alias) => {
    if (syntax.kind === "UnionType") return optionalObjectValue(syntax, alias, type, read, "field", storageContainer);
    const container = storageContainer(syntax);
    if (container === null || storage?.kind !== (container.kind === "TypeLiteral" ? "shape" : "declared")) return null;
    return admit(1, implicit ? 2 : 1) ? { type, container, alias, presence: implicit ? { storage: fieldStorage, present: type } : null } : undefined;
  });
}

interface OptionalUnionFrame {
  readonly union: ObjectUnion;
  readonly arms: ObjectUnion["types"]["nodes"];
  readonly owner: ObjectAlias | null;
  readonly allowsPresent: boolean;
  readonly nextArm: number;
  readonly sawPresent: boolean;
  readonly sawAbsence: boolean;
  readonly active: Set<ObjectUnion>;
  readonly previous: OptionalUnionFrame | null;
}

interface OptionalObjectValue<Container extends HoldingContainer> {
  readonly type: TyId;
  readonly container: Container;
  readonly alias: ObjectAlias | null;
  readonly presence: SourceObjectFieldPresence;
}

function optionalObjectValue<Container extends HoldingContainer>(annotation: ObjectUnion, alias: ObjectAlias | null,
  type: TyId, read: CheckedSourceObjectRead, use: "storage" | "field", container: (syntax: ObjectSyntax) => Container | null):
  OptionalObjectValue<Container> | null | undefined {
  const { typeOf, admit } = read;
  let arms = annotation.types.nodes;
  if (arms.length < 2) return null;
  if (!admit(1, 0)) return undefined;
  const storage = typeOf(type);
  if (storage?.kind !== "optional") return null;
  let present: Container | null = null;
  let owner = alias;
  let sawPresent = false;
  let sawAbsence = false;
  let union = annotation;
  let unionOwner = alias;
  let allowsPresent = true;
  let nextArm = 0;
  let previous: OptionalUnionFrame | null = null;
  let active: Set<ObjectUnion> | null = null;
  for (;;) {
    if (nextArm === arms.length) {
      if (!sawAbsence || sawPresent !== allowsPresent) return null;
      if (previous === null) break;
      if (!admit(1, 0)) return undefined;
      previous.active.delete(union);
      sawPresent ||= previous.sawPresent;
      sawAbsence ||= previous.sawAbsence;
      ({ union, arms, owner: unionOwner, allowsPresent, nextArm, previous } = previous);
      continue;
    }
    if (!admit(1, 0)) return undefined;
    const offered = arms[nextArm++];
    if (offered === undefined || offered.parent !== union.id || offered.tsonic.type.kind !== "available") return null;
    const armType = offered.tsonic.type.value;
    const arm = transparentAnnotation(offered, armType, read);
    if (arm == null) return arm;
    if (arm.kind === "TypeLiteral" || arm.kind === "MappedType" || isObjectAliasReference(arm) && armType === storage.value) {
      if (!allowsPresent || armType !== storage.value) return null;
      if (!admit(1, 0)) return undefined;
      const selected = typeOf(storage.value);
      if (selected?.kind !== "shape" && selected?.kind !== "declared") return null;
      let selectedOwner = unionOwner;
      const reached = objectAnnotation(arm, storage.value, read, use, () => selected, (syntax, leafAlias) => {
        const actual = container(syntax);
        if (actual === null || (actual.kind === "TypeLiteral" || actual.kind === "MappedType") !== (selected.kind === "shape")) return null;
        selectedOwner = leafAlias ?? unionOwner;
        return actual;
      });
      if (reached == null) return reached;
      if (present !== null && (present !== reached || owner !== selectedOwner)) return null;
      present = reached;
      owner = selectedOwner;
      sawPresent = true;
    } else if (absenceAnnotation(arm)) {
      if (!admit(1, 0)) return undefined;
      const native = typeOf(armType);
      if (native?.kind !== "intrinsic" || native.intrinsic !== "absence") return null;
      sawAbsence = true;
    } else if (isObjectAliasReference(arm) || arm.kind === "UnionType") {
      const allowsNestedPresent = armType === type;
      if (allowsNestedPresent) {
        if (!allowsPresent) return null;
      } else {
        if (!admit(1, 0)) return undefined;
        const native = typeOf(armType);
        if (native?.kind !== "intrinsic" || native.intrinsic !== "absence") return null;
      }
      const opened = objectAnnotation<true | Pick<OptionalUnionFrame, "union" | "arms" | "owner">>(arm, armType, read, "field", () => typeOf(armType), (syntax, nestedOwner) => {
        if (syntax.kind !== "UnionType")
          return syntax.kind !== "InterfaceDeclaration" && syntax.kind !== "ClassDeclaration" && !allowsNestedPresent && absenceAnnotation(syntax) ? true : null;
        if (!admit(1, 0)) return undefined;
        if (syntax === union || active?.has(syntax) === true) return null;
        const nestedArms = syntax.types.nodes;
        if (nestedArms.length < 2) return null;
        return admit(1, active === null ? 5 : 3) ? { union: syntax, arms: nestedArms, owner: nestedOwner ?? unionOwner } : undefined;
      });
      if (opened == null) return opened;
      if (opened === true) {
        sawAbsence = true;
        continue;
      }
      if (active === null) {
        active = new Set();
        active.add(union);
      }
      active.add(opened.union);
      previous = { union, arms, owner: unionOwner, allowsPresent, nextArm, sawPresent, sawAbsence, active, previous };
      ({ union, arms, owner: unionOwner } = opened);
      allowsPresent = allowsNestedPresent;
      nextArm = 0;
      sawPresent = false;
      sawAbsence = false;
    } else {
      return null;
    }
  }
  if (present === null) return null;
  return admit(1, 2) ? { type: storage.value, container: present, alias: owner,
    presence: { storage: type, present: storage.value } } : undefined;
}

function selectedField(access: Access, optional: boolean): DefId | null {
  if (access.kind === "ElementAccessExpression" && !("key" in access.tsonic)) return null;
  if (optional && access.tsonic.role !== "value" || access.tsonic.role === "enum-member" || access.tsonic.role === "number-constant" || access.tsonic.role === "array-extent"
    || access.tsonic.role === "string-extent" || access.tsonic.origins.kind !== "available"
    || access.tsonic.origins.value.length !== 1 || access.tsonic.accessor.kind !== "available" || access.tsonic.accessor.value !== null) return null;
  const origin = access.tsonic.origins.value[0];
  if (origin?.kind !== "declared") return null;
  if (access.tsonic.role === "assignment-target") {
    if (checkedMemberStorageOf(access) === null || access.tsonic.place.kind !== "available") return null;
    const step = access.tsonic.place.value.step;
    const chosen = step?.kind === "member" && step.origins.length === 1 ? step.origins[0] : undefined;
    if (chosen?.kind !== "declared" || chosen.declaration !== origin.declaration) return null;
  }
  return origin.declaration;
}

interface ReachedField {
  readonly access: Access;
  readonly declaration: DefId;
  readonly optional: boolean;
}

type FieldContinuation = ReachedField & { readonly sameChain: boolean };

interface CheckedField {
  readonly access: Access;
  readonly proof: SourceObjectField;
  readonly value: FieldValue | null;
}

type ObjectOperandSelection<Proof> = (holding: SourceObjectHolding, container: ObjectContainer, parent: SourceObjectField | null) => Proof | null;

function fieldHolding(source: CheckedField, value: FieldValue, read: CheckedSourceObjectRead, optional: boolean, sameChain: boolean): SourceObjectHolding | null {
  const { admit } = read;
  const payload = source.access.tsonic;
  const required = !optional || sameChain ? value.type : undefined;
  const storage = optional ? value.presence?.storage ?? required : required;
  const receiver = optional ? value.presence?.present ?? required : required;
  if (payload.role !== "value" || receiver === undefined || storage === undefined) return null;
  const checked = payload.value.views.read;
  if (checked.kind !== "available") return null;
  if (checked.value !== storage) {
    if (!sameChain || value.presence !== null || !admit(2, 0)) return null;
    const lifted = read.typeOf(checked.value);
    if (lifted?.kind !== "optional" || lifted.value !== storage) return null;
  }
  if (!admit(0, 1)) return null;
  const { proof } = source;
  const declaration = fieldMemberOwner(value, proof.field);
  switch (proof.kind) {
    case "local": return { kind: "local", local: proof.local, declaration, receiver };
    case "class-receiver": return { kind: "class-receiver", at: proof.at, declaration, receiver };
    case "application-result": return { kind: "application-result", at: proof.at, declaration, receiver };
  }
}

function fieldMemberOwner(value: FieldValue, declaration: DefId): DefId {
  return value.container.kind === "TypeLiteral" ? value.alias?.tsonic.definition ?? declaration : value.container.tsonic.definition;
}

function applicationResultField<Proof>(body: HirBody, source: Access["expression"], call: Extract<HirNode, { readonly kind: "CallExpression" | "NewExpression" }>,
  read: CheckedSourceObjectRead, optional: boolean, select: (holding: SourceObjectHolding, owner: ClassContainer) => Proof | null): Proof | null {
  const { admit, nodeOf, itemOf } = read;
  if (!admit(4 + body.body.length, 2)) return null;
  const at = { body: body.body, node: source.id };
  if (nodeOf({ kind: "body", value: at }) !== source) return null;
  const ownsApplication = () => call === source || admit(1 + body.body.length, 1)
    && nodeOf({ kind: "body", value: { body: body.body, node: call.id } }) === call;
  if (call.kind === "NewExpression") {
    if (optional || !ownsApplication()) return null;
    return qualifySourceAllocation(call, null, read, (declaration, owner, receiver) =>
      admit(1, 1) ? select({ kind: "application-result", at, declaration, receiver }, owner) : null);
  }
  const phase = call.tsonic;
  if (call.questionDotToken !== null || !ordinaryObjectRepresentation(phase.core) || !ownsApplication()) return null;
  const application = phase.application;
  const result = phase.views.read;
  if (application.kind !== "available" || application.value.kind !== "call" || result.kind !== "available") return null;
  const { candidates, resolvedSignature } = application.value;
  if (candidates.kind !== "available" || resolvedSignature.kind !== "available" || resolvedSignature.value === null
    || !admit(3, 0)) return null;
  const list = body.candidateLists[candidates.value];
  const candidate = list?.id === candidates.value && list.candidates.length === 1 ? list.candidates[0] : undefined;
  if (candidate === undefined || candidate.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== resolvedSignature.value
    || candidate.conditionalFailure.kind !== "available" || candidate.conditionalFailure.value !== null
    || !admit(1 + candidate.declaration.length, 0)) return null;
  const callee = itemOf(candidate.declaration);
  if (callee?.kind !== "MethodDeclaration" && callee?.kind !== "FunctionDeclaration" || callee.tsonic.definition !== candidate.declaration
    || !admit(1, 0))
    return null;
  const storage = read.typeOf(result.value);
  let receiver = result.value;
  if (optional) {
    if (storage?.kind !== "optional" || !admit(1, 0)) return null;
    receiver = storage.value;
  }
  const term = optional ? read.typeOf(receiver) : storage;
  if (term?.kind !== "declared" || term.facet !== "instance" || term.extent !== null || !admit(2 + term.definition.length, 0)) return null;
  const pointed = itemOf(term.definition);
  if (pointed?.kind !== "ClassDeclaration" || pointed.tsonic.definition !== term.definition
    || !checkedReferenceClass(pointed, admit) || !admit(1, 1)) return null;
  return select({ kind: "application-result", at, declaration: term.definition, receiver }, pointed);
}

function sourceObjectFields(body: HirBody, read: CheckedSourceObjectRead) {
  const { nodeOf, admit } = read;
  let fields: Map<NodeId, CheckedField> | null = null;
  const select = (reached: ReachedField, holding: SourceObjectHolding,
    container: ObjectContainer, parent: SourceObjectField | null): CheckedField | null => {
    if (!admit(1, 0)) return null;
    const memberOwner = holding.declaration;
    return qualifiedSourceField(memberOwner, container, reached.declaration, read, (property, inheritedFrom) => {
      const value = fieldValue(property, read);
      if (value === undefined) return null;
      const access = reached.access;
      const payload = access.tsonic;
      const presence = value?.presence ?? null;
      if (presence !== null && (payload.role === "assignment-target" ? checkedMemberStorageOf(access)?.write !== presence.storage
        : payload.role !== "value" || payload.value.views.read.kind !== "available"
          || payload.value.views.read.value !== presence.storage && payload.value.views.read.value !== presence.present)) return null;
      let initialization: SourceObjectField["initialization"];
      const step = payload.role === "assignment-target" && payload.place.kind === "available" ? payload.place.value.step : null;
      if (step?.kind === "member" && step.initialization === true) {
        if (holding.kind !== "class-receiver" || parent !== null || inheritedFrom !== undefined
          || container.kind !== "ClassDeclaration" || holding.declaration !== memberOwner
          || !admit(1 + body.owner.length, 0)) return null;
        const constructor = read.itemOf(body.owner);
        if (constructor?.kind !== "Constructor" || constructor.parent !== container.id
          || constructor.body !== body.root || constructor.tsonic.body !== body.body
          || constructor.tsonic.parent !== memberOwner || constructor.tsonic.definition !== body.owner
          || !admit(1, 0)) return null;
        const modifiers = property.modifiers?.nodes;
        if (modifiers === undefined) return null;
        let readonly = false;
        for (let index = 0; index < modifiers.length; index += 1) {
          if (!admit(1, 0)) return null;
          const modifier = modifiers[index];
          if (modifier?.kind === "ReadonlyKeyword" && modifier.parent === property.id) { readonly = true; break; }
        }
        if (!readonly || !admit(1, 1)) return null;
        initialization = checkedMemberStorageOf(access) ?? undefined;
        if (initialization === undefined) return null;
      }
      if (!admit(1, fields === null ? 5 : 4)) return null;
      const row: CheckedField = { access, proof: { ...holding, container: container.kind === "TypeLiteral" ? "structural" : "nominal", ...(inheritedFrom === undefined ? null : { inheritedFrom }),
        occurrence: { body: body.body, node: access.id }, field: reached.declaration, parent,
        requiredReference: presence === null ? value?.type ?? null : null, presence,
        ...(initialization === undefined ? null : { initialization }) }, value };
      (fields ??= new Map()).set(access.id, row);
      return row;
    });
  };
  const field = (access: Access, before: LocalRef | null, role: "value" | "assignment-target" | null): HoldingProof<CheckedField> => {
    let current = access;
    let pending: FieldContinuation[] | null = null;
    let visited: Set<Access> | null = null;
    const finish = (base: CheckedField | null): CheckedField | null => {
      let ready = base;
      while (ready !== null && pending !== null && pending.length !== 0) {
        if (!admit(1, 0)) return null;
        const next = pending.pop();
        const value = ready.value;
        if (next === undefined || value === null) return null;
        const holding = fieldHolding(ready, value, read, next.optional, next.sameChain);
        ready = holding === null ? null : select(next, holding, value.container, ready.proof);
      }
      return ready;
    };
    for (;;) {
      if (!admit(1, 0)) return null;
      const prior = fields?.get(current.id);
      if (prior === undefined) {
        if (visited?.has(current) === true || nodeOf({ kind: "body", value: { body: body.body, node: current.id } }) !== current) return null;
      } else if (prior.access !== current) return null;
      if (current === access && role !== null && current.tsonic.role !== role) return null;
      if (prior !== undefined) return finish(prior);
      const optional = current.questionDotToken !== null;
      const declaration = selectedField(current, optional);
      if (declaration === null) return null;
      const expression = current.expression;
      const receiver = admittedOperand(expression, admit);
      if (receiver === null) return null;
      if (receiver.kind === "PropertyAccessExpression" || receiver.kind === "ElementAccessExpression" && "key" in receiver.tsonic) {
        if (!admit(1, pending === null ? 5 : 3)) return null;
        const sameChain = receiver === expression && current.flags.includes("OptionalChain") && receiver.flags.includes("OptionalChain");
        (visited ??= new Set()).add(current);
        (pending ??= []).push({ access: current, declaration, optional, sameChain });
        current = receiver;
        continue;
      }
      if (receiver.kind === "ThisKeyword") {
        if (optional) return null;
        if (!admit(1 + body.body.length, 1)) return null;
        const at = { body: body.body, node: expression.id };
        if (nodeOf({ kind: "body", value: at }) !== expression) return null;
        if (receiver !== expression) {
          if (!admit(1 + body.body.length, 1)
            || nodeOf({ kind: "body", value: { body: body.body, node: receiver.id } }) !== receiver) return null;
        }
        if (receiver.tsonic.role !== "value") return null;
        const selected = receiver.tsonic.value.views.read;
        if (selected.kind !== "available" || !admit(1, 0)) return null;
        const type = read.typeOf(selected.value);
        if (type?.kind !== "self" || !admit(1 + type.owner.length, 0)) return null;
        const owner = read.itemOf(type.owner);
        if (owner?.kind !== "ClassDeclaration" || owner.tsonic.definition !== type.owner
          || !checkedReferenceClass(owner, read.admit)
          || !admit(1, 2)) return null;
        const reached = { access: current, declaration, optional };
        return finish(select(reached, { kind: "class-receiver", at, declaration: type.owner, receiver: selected.value }, owner, null));
      }
      if (receiver.kind === "CallExpression" || receiver.kind === "NewExpression")
        return applicationResultField(body, expression, receiver, read, optional, (holding, owner) =>
          finish(select({ access: current, declaration, optional }, holding, owner, null)));
      return localObjectOperand(body, receiver, read, before, true, optional, (actual, container) =>
        finish(select({ access: current, declaration, optional }, actual, container, null)));
    }
  };
  return { field, ready: (node: NodeId) => fields?.get(node)?.proof ?? null };
}

function settleHolding<Proof extends object | "reference" | "reference-optional">(result: HoldingProof<Proof>, read: CheckedSourceObjectRead): Proof | null {
  if (result === null || typeof result !== "object" || !("resumeHolding" in result)) return result;
  for (;;) {
    if (!read.admit(1, 3)) return null;
    const active = new Set<Access>();
    active.add(result.access);
    const pending: SavedHolding<CheckedField>[] = [];
    let field = sourceObjectFields(result.sourceBody, read).field(result.access, result.before, null);
    for (;;) {
      if (field === null) return null;
      if ("resumeHolding" in field) {
        if (!read.admit(1, 0) || active.has(field.access) || !read.admit(1, 3)) return null;
        active.add(field.access);
        pending.push(field);
        field = sourceObjectFields(field.sourceBody, read).field(field.access, field.before, null);
        continue;
      }
      if (pending.length === 0) break;
      if (!read.admit(1, 0)) return null;
      const next = pending.pop();
      if (next === undefined) return null;
      active.delete(next.access);
      field = next.resumeHolding(field);
    }
    result = result.resumeHolding(field);
    if (result === null || typeof result !== "object" || !("resumeHolding" in result)) return result;
  }
}

export const checkedSourceObjectFieldsOf: CheckedSourceObjectFieldsOf = (body, read) => {
  const source = sourceObjectFields(body, read);
  const field: CheckedSourceObjectFieldReader = access => settleHolding(source.field(access, null, null), read)?.proof ?? null;
  const presence = (sourceOperand: HirNode): SourceObjectFieldPresence | null => {
    const operand = admittedOperand(sourceOperand, read.admit);
    if (operand === null) return null;
    if (operand.kind === "PropertyAccessExpression")
      return settleHolding(source.field(operand, null, "value"), read)?.proof.presence ?? null;
    if (operand.kind !== "Identifier" || !read.admit(1, 0) ||
      read.nodeOf({ kind: "body", value: { body: body.body, node: operand.id } }) !== operand) return null;
    const payload = operand.tsonic;
    if (payload.role !== "value" || payload.resolution.kind !== "local" || payload.value.views.read.kind !== "available") return null;
    const actual = payload.value.views.read.value;
    return settleHolding(sourceObjectHolding((_holding, _container, value) =>
      value !== null && (value.storage === actual || value.present === actual) ? value : null,
    body, payload.resolution.local, read), read);
  };
  return { field, presence, ready: source.ready };
};

function localObjectOperand<Proof extends object>(body: HirBody, operand: HirNode, read: CheckedSourceObjectRead, before: LocalRef | null,
  retainField: boolean, optional: boolean, select: (holding: SourceObjectHolding, container: ObjectContainer) => Proof | null): HoldingProof<Proof> {
  const asserted = operand.kind === "NonNullExpression" ? operand : null;
  let local = operand;
  if (asserted !== null) {
    if (!read.admit(2 + body.body.length, 1) || read.nodeOf({ kind: "body", value: { body: body.body, node: asserted.id } }) !== asserted)
      return null;
    const child = asserted.expression;
    if (child.parent !== asserted.id || !read.admit(1 + body.body.length, 1)
      || read.nodeOf({ kind: "body", value: { body: body.body, node: child.id } }) !== child) return null;
    const selected = admittedOperand(child, read.admit);
    if (selected === null) return null;
    local = selected;
  }
  if (local.kind !== "Identifier") return null;
  const payload = local.tsonic;
  if (payload.role !== "value") return null;
  const resolution = payload.resolution;
  if (resolution.kind !== "local" || retainField && !read.admit(0, 1)) return null;
  return sourceObjectHolding((holding, container, presence) => {
    if (container.kind === "MappedType") return null;
    if (presence === null) return asserted !== null ? null : select(holding, container);
    const actual = payload.value.views.read;
    if (actual.kind !== "available") return null;
    if (asserted === null) {
      if (actual.value !== (optional ? presence.storage : presence.present)) return null;
    } else {
      const result = asserted.tsonic.views.read;
      if (optional || actual.value !== presence.storage || result.kind !== "available" || result.value !== presence.present) return null;
    }
    return read.admit(1, 1) ? select({ ...holding, receiver: presence.present }, container) : null;
  }, body, resolution.local, read, before, local);
}

function heldObjectOperand<Proof extends object>(body: HirBody, operand: HirNode, read: CheckedSourceObjectRead,
  select: ObjectOperandSelection<Proof>): Proof | null {
  if (operand.kind === "Identifier" || operand.kind === "NonNullExpression")
    return settleHolding(localObjectOperand(body, operand, read, null, false, false, (holding, container) =>
      select(holding, container, null)), read);
  if (operand.kind === "CallExpression" || operand.kind === "NewExpression")
    return applicationResultField(body, operand, operand, read, false, (holding, owner) => select(holding, owner, null));
  if (operand.kind !== "PropertyAccessExpression" || operand.tsonic.role !== "value" || !read.admit(1, 3)) return null;
  const source = settleHolding(sourceObjectFields(body, read).field(operand, null, null), read);
  if (source === null || source.value === null) return null;
  const { value, proof } = source;
  const holding = fieldHolding(source, value, read, false, false);
  return holding === null ? null : select(holding, value.container, proof);
}

function qualifiedSourceProperty(owner: DefId, container: ObjectContainer, definition: DefId, field: HirNode | null,
  read: CheckedSourceObjectRead): Property | null {
  if (field?.kind !== "PropertySignature" && field?.kind !== "PropertyDeclaration"
    || (field.kind === "PropertyDeclaration") !== (container.kind === "ClassDeclaration")
    || field.postfixToken?.kind === "ExclamationToken" || field.tsonic.parent !== owner
    || field.parent !== container.id
    || field.tsonic.declaration.kind !== "definition" || field.tsonic.declaration.definition !== definition
    || !ordinaryObjectRepresentation(field.tsonic.core)) return null;
  return field.kind === "PropertyDeclaration" && excludesRuntimeDeclaration(field, read.admit) !== false ? null : field;
}

function verifyParameterProperty(field: ParameterDeclaration<CheckedPhase>, definition: DefId,
  read: CheckedParameterPropertyRead, verifyOwner: (parent: DefId, node: NodeId) => boolean): field is CheckedParameterProperty {
  const { admit, itemOf, bodyOf, nodeOf } = read;
  if (!admit(1, 0) || field.name.kind !== "Identifier" || !ordinaryObjectRepresentation(field.tsonic.core)) return false;
  const constructorId = field.tsonic.parent;
  const declaration = field.tsonic.declaration;
  if (constructorId === null || declaration.kind !== "local" || field.dotDotDotToken !== null || field.flags.includes("Ambient"))
    return false;
  const modifiers = field.modifiers?.nodes;
  if (modifiers === undefined) return false;
  let placed = false;
  for (let position = 0; position < modifiers.length; position += 1) {
    if (!admit(1, 0)) return false;
    const modifier = modifiers[position];
    if (modifier === undefined || modifier.parent !== field.id) return false;
    switch (modifier.kind) {
      case "PublicKeyword": case "ProtectedKeyword": case "PrivateKeyword": case "ReadonlyKeyword": case "OverrideKeyword":
        placed = true;
        break;
    }
  }
  if (!placed || !admit(1 + constructorId.length, 0)) return false;
  const constructor = itemOf(constructorId);
  if (constructor?.kind !== "Constructor" || constructor.id !== field.parent || constructor.parent === null
    || constructor.tsonic.definition !== constructorId || constructor.tsonic.parent === null || constructor.body === null
    || constructor.tsonic.body !== declaration.local.body || !ordinaryObjectRepresentation(constructor.tsonic.core)
    || !verifyOwner(constructor.tsonic.parent, constructor.parent)) return false;
  const { body, local } = declaration.local;
  if (!admit(1 + body.length, 0)) return false;
  const reached = bodyOf(body);
  if (reached?.owner !== constructorId || reached.body !== body || reached.root !== constructor.body || !admit(1, 0)) return false;
  const slot = reached.locals[local];
  return slot?.id === local && slot.role === "parameter"
    && slot.declaration.kind === "item" && slot.declaration.value.owner === definition && slot.declaration.value.node === field.id
    && admit(1 + definition.length, 0) && nodeOf(slot.declaration) === field;
}

type CheckedHeritageClause = Extract<HirNode, { readonly kind: "HeritageClause" }>;
type CheckedHeritageOperand = Extract<HirNode, { readonly kind: "ExpressionWithTypeArguments" }>;

function walkNominalHeritage<Stop extends object>(
  owner: Parameters<CheckedInterfaceHeritageSourcesOf>[0], role: "ExtendsKeyword" | "ImplementsKeyword",
  admit: () => Stop | null, visit: (clause: CheckedHeritageClause, operand: CheckedHeritageOperand) => Stop | null,
): Stop | "clause" | "multiplicity" | "operand" | null {
  const header = admit();
  if (header !== null) return header;
  const clauses = owner.heritageClauses?.nodes ?? [];
  let seen = false;
  for (let position = 0; position < clauses.length; position += 1) {
    const row = admit();
    if (row !== null) return row;
    const clause = clauses[position];
    if (clause === undefined || clause.parent !== owner.id || clause.origin.module !== owner.origin.module)
      return "clause";
    if (clause.token !== role) continue;
    if (seen) return "multiplicity";
    const types = clause.types.nodes;
    if (role === "ExtendsKeyword" && owner.kind !== "InterfaceDeclaration" ? types.length !== 1 : types.length === 0) return "multiplicity";
    for (let index = 0; index < types.length; index += 1) {
      const slot = admit();
      if (slot !== null) return slot;
      const selected = types[index];
      if (selected === undefined || selected.parent !== clause.id || selected.origin.module !== owner.origin.module)
        return "operand";
      const result = visit(clause, selected);
      if (result !== null) return result;
    }
    seen = true;
  }
  return null;
}

export const checkedClassBaseSourceOf: CheckedClassBaseSourceOf = (owner, read) => {
  let base: CheckedHeritageClause | null = null;
  let operand: CheckedHeritageOperand | null = null;
  const result = walkNominalHeritage(owner, "ExtendsKeyword", read.admit, (clause, selected) => {
    const stopped = read.check(selected);
    if (stopped !== null) return stopped;
    base = clause;
    operand = selected;
    return null;
  });
  if (typeof result === "string") return read.invalid(result === "multiplicity" ? "base" : result);
  if (result !== null) return result;
  return base === null || operand === null ? read.root() : read.base(base, operand);
};

export const checkedInterfaceHeritageSourcesOf: CheckedInterfaceHeritageSourcesOf = (owner, read) => {
  const result = walkNominalHeritage(owner, owner.kind === "InterfaceDeclaration" ? "ExtendsKeyword" : "ImplementsKeyword", read.admit, read.visit);
  return typeof result !== "string" ? result : read.invalid(result === "multiplicity" ? "interfaces" : result);
};

export function checkedDirectBase(
  owner: ClassContainer | Extract<HirNode, { readonly kind: "ClassExpression" }>,
  admit: () => boolean,
): "extends" | "no-base" | "malformed" | "stopped" {
  const clauses = owner.heritageClauses?.nodes;
  if (clauses !== undefined) for (let position = 0; position < clauses.length; position += 1) {
    if (!admit()) return "stopped";
    const clause = clauses[position];
    if (clause === undefined) return "malformed";
    if (clause.token === "ExtendsKeyword") return "extends";
  }
  return "no-base";
}

export const checkedParameterPropertyPlacementOf: CheckedParameterPropertyPlacementOf = (field, owner, container, definition, read) => {
  if (!verifyParameterProperty(field, definition, read, (parent, node) => parent === owner && node === container.id)) return null;
  let placement: CheckedHeritageOperand | "entry" = "entry";
  const stop = walkNominalHeritage(container, "ExtendsKeyword", () => read.admit(1, 0) ? null : read, (_clause, operand) => {
    placement = operand;
    return null;
  });
  return stop === null ? placement : null;
};

const noBaseSource: { readonly kind: "no-base" } = { kind: "no-base" };

export const checkedDeclaringClassOf: CheckedDeclaringClassOf = (container, target, read) => {
  if (container.tsonic.definition === target) return container;
  if (!read.admit(1, 1)) return null;
  const visited = new Set<DefId>();
  let current = container;
  for (;;) {
    if (!read.admit(1, 0)) return null;
    const identity = current.tsonic.definition;
    if (!read.admit(identity.length, 1) || visited.has(identity)) return null;
    visited.add(identity);
    const base = checkedClassBaseSourceOf<ClassContainer | typeof noBaseSource | "outside", typeof noBaseSource>(current, {
      admit: () => read.admit(1, 0) ? null : noBaseSource,
      check: () => null,
      root: () => "outside",
      invalid: () => noBaseSource,
      base: (_clause, operand): ClassContainer | typeof noBaseSource => {
        if (!read.admit(1, 0)) return noBaseSource;
        const phase = operand.tsonic;
        if (phase.role !== "heritage" || phase.type.kind !== "available") return noBaseSource;
        const type = read.typeOf(phase.type.value);
        if (type?.kind !== "declared" || type.facet !== "instance" || type.extent !== null
          || !read.admit(1 + type.definition.length, 0)) return noBaseSource;
        const next = read.itemOf(type.definition);
        return next?.kind === "ClassDeclaration" && next.tsonic.definition === type.definition
          && checkedReferenceClass(next, read.admit) ? next : noBaseSource;
      },
    });
    if (base === "outside") return base;
    if (base.kind !== "ClassDeclaration") return null;
    if (base.tsonic.definition === target) return base;
    current = base;
  }
};

function qualifiedSourceField<Value>(owner: DefId, container: ObjectContainer, definition: DefId, read: CheckedSourceObjectRead,
  complete: (field: SourceField, inheritedFrom: DefId | undefined) => Value | null): Value | null {
  const field = read.itemOf(definition);
  let inheritedFrom: DefId | undefined;
  const selectClass = (parent: DefId, node: NodeId): ClassContainer | null => {
    if (container.kind !== "ClassDeclaration") return null;
    const selected = parent === owner ? container : checkedDeclaringClassOf(container, parent, read);
    if (selected === "outside" || selected?.id !== node || field?.origin.module !== selected.origin.module) return null;
    if (selected !== container) inheritedFrom = parent;
    return selected;
  };
  let selected: SourceField | null;
  if (field?.kind === "Parameter") {
    selected = container.kind === "ClassDeclaration"
      && verifyParameterProperty(field, definition, read, (parent, node) => selectClass(parent, node) !== null) ? field : null;
  } else if (field?.kind === "PropertyDeclaration" && field.tsonic.parent !== owner) {
    const parent = field.tsonic.parent;
    const node = field.parent;
    const declaring = parent === null || node === null ? null : selectClass(parent, node);
    selected = declaring === null || parent === null ? null : qualifiedSourceProperty(parent, declaring, definition, field, read);
  } else selected = qualifiedSourceProperty(owner, container, definition, field, read);
  return selected === null ? null : complete(selected, inheritedFrom);
}

interface ReferenceSurface {
  readonly owner: DefId;
  readonly syntax: TypeLiteral;
  readonly members: readonly Member[];
}

interface ReferenceField {
  readonly declaration: DefId;
  readonly type: TyId;
  readonly nested: FieldValue | null;
}

interface ReferenceFrame {
  readonly caller: ReferenceSurface;
  readonly formal: ReferenceSurface;
  readonly parent: number | null;
  readonly callerAlias: ObjectAlias | null;
  readonly formalAlias: ObjectAlias | null;
  position: number;
}

function directOrigin(origins: Member["origins"], declaration: DefId): boolean {
  const origin = origins[0];
  return origins.length === 1 && origin?.kind === "declared" && origin.declaration === declaration;
}

function isStaticTextPropertyName(name: PropertyName<CheckedPhase>):
  name is Extract<PropertyName<CheckedPhase>, { readonly kind: "Identifier" | "StringLiteral" }> {
  return name.kind === "Identifier" || name.kind === "StringLiteral";
}

function matchesStaticTextPropertyName(name: PropertyName<CheckedPhase>, key: string, admit: CheckedSourceObjectRead["admit"]): boolean {
  if (!isStaticTextPropertyName(name)) return false;
  const text = name.text;
  return admit(text.length + key.length, 0) && text === key;
}

function referenceSurface(owner: DefId, syntax: TypeLiteral, type: TyId, read: CheckedSourceObjectRead): ReferenceSurface | null {
  if (!read.admit(1, 0)) return null;
  const term = read.typeOf(type);
  if (term?.kind !== "shape" || term.indexes.length !== 0 || term.calls.length !== 0 || term.constructs.length !== 0
    || term.members.length !== syntax.members.nodes.length || !read.admit(0, 1)) return null;
  return { owner, syntax, members: term.members };
}

function referenceField(surface: ReferenceSurface, member: Member, read: CheckedSourceObjectRead): ReferenceField | null {
  if (!read.admit(1, 0) || member.kind !== "property" || member.key.kind === "symbol" || member.read === null
    || (member.readonly ? member.write !== null : member.write !== member.read)) return null;
  const origin = member.origins[0];
  if (member.origins.length !== 1 || origin?.kind !== "declared" || !directOrigin(member.readOrigins, origin.declaration)
    || (member.readonly ? member.writeOrigins.length !== 0 : !directOrigin(member.writeOrigins, origin.declaration))) return null;
  const field = qualifiedSourceProperty(surface.owner, surface.syntax, origin.declaration, read.itemOf(origin.declaration), read);
  if (field === null || (field.postfixToken?.kind === "QuestionToken") !== member.optional
    || (member.key.kind === "text" ? !matchesStaticTextPropertyName(field.name, member.key.value, read.admit)
      : field.name.kind !== "NumericLiteral")) return null;
  const annotation = field.type;
  const declared = field.tsonic.declaredType;
  if (annotation === null || annotation.parent !== field.id || declared.kind !== "available" || declared.value === null
    || annotation.tsonic.type.kind !== "available" || annotation.tsonic.type.value !== declared.value) return null;
  const nested = fieldValue(field, read);
  if (nested === undefined || !read.admit(1, 0)) return null;
  const storage = read.typeOf(member.read);
  const present = storage?.kind === "optional" ? storage.value : member.read;
  if (present !== declared.value && member.read !== declared.value
    || member.read !== declared.value && !member.optional
    || nested !== null && (present !== nested.type || (storage?.kind === "optional") !== (nested.presence !== null || member.optional))
    || !read.admit(0, 1)) return null;
  return { declaration: origin.declaration, type: member.read, nested };
}

function nativeLeaf(type: TypeTerm | undefined): boolean {
  return type?.kind === "primitive" || type?.kind === "string"
    || type?.kind === "intrinsic" && type.intrinsic === "bigint";
}

function enterReferenceAlias(alias: ObjectAlias, ancestors: Set<ObjectAlias> | null,
  admit: CheckedSourceObjectRead["admit"]): Set<ObjectAlias> | null {
  if (!admit(1, 0) || ancestors?.has(alias) || !admit(1, ancestors === null ? 2 : 1)) return null;
  return (ancestors ?? new Set()).add(alias);
}

export const checkedArgumentPlacementOf: CheckedArgumentPlacementOf = node => {
  if (node.kind !== "CallExpression") return null;
  const passing = node.tsonic.core.argumentPassing;
  return passing.kind === "available" && passing.value?.role === "argument" ? passing.value : null;
};

export const checkedArgumentOperandOf: CheckedArgumentOperandOf = (node, placement, body) => {
  const { storageExpression } = placement;
  if (storageExpression.kind !== "body" || storageExpression.value.body !== body || node.questionDotToken !== null
    || node.arguments.nodes.length !== 1) return null;
  const operand = node.arguments.nodes[0];
  return operand?.id === storageExpression.value.node && operand.parent === node.id && operand.kind !== "SpreadElement" ? operand : null;
};

export const checkedNativeArgumentStorageOf: CheckedNativeArgumentStorageOf = (argument, read) => {
  if (!read.admit(1 + argument.body.length, 0)) return null;
  const syntax = read.nodeOf({ kind: "body", value: argument });
  if (syntax === null || syntax.id !== argument.node) return null;
  let operand = admittedOperand(syntax, read.admit);
  if (operand?.kind === "CallExpression") {
    const placement = checkedArgumentPlacementOf(operand);
    if (placement !== null) {
      if (!read.admit(1, 0)) return null;
      const child = checkedArgumentOperandOf(operand, placement, argument.body);
      operand = child === null ? null : admittedOperand(child, read.admit);
    }
  }
  if (operand?.kind === "CallExpression" && read.returnedLocationOf !== undefined)
    return read.admit(1, 0) ? read.returnedLocationOf(argument.body, operand.id) : null;
  if (operand?.kind !== "Identifier" || operand.tsonic.role !== "value") return null;
  const resolution = operand.tsonic.resolution;
  if (resolution.kind === "declarations") {
    if (!read.admit(1, 0) || resolution.definitions.length !== 1) return null;
    const definition = resolution.definitions[0];
    if (definition === undefined || !read.admit(4 + definition.length, 0)) return null;
    const declaration = read.itemOf(definition);
    if (declaration?.kind !== "VariableDeclaration" || !("declaration" in declaration.tsonic)
      || declaration.tsonic.declaration.kind !== "definition" || declaration.tsonic.declaration.definition !== definition) return null;
    if (!read.admit(2 + declaration.origin.module.length + operand.origin.module.length, 0)
      || declaration.origin.module !== operand.origin.module || declaration.flags.includes("Ambient")) return null;
    const list = read.parentOf(declaration);
    if (list?.kind !== "VariableDeclarationList" || list.id !== declaration.parent || !read.admit(2, 0)) return null;
    const statement = read.parentOf(list);
    if (statement?.kind !== "VariableStatement" || statement.id !== list.parent || statement.declarationList !== list || !read.admit(2, 0)) return null;
    const root = read.parentOf(statement);
    if (root?.kind !== "SourceFile" || root.id !== statement.parent) return null;
    return list.flags.includes("Const") ? "readonly" : "mutable";
  }
  if (resolution.kind !== "local") return null;
  const selected = resolution.local;
  if (!read.admit(2 + selected.body.length, 0)) return null;
  const body = read.bodyOf(selected.body);
  if (body?.body !== selected.body) return null;
  const local = body.locals[selected.local];
  if (local?.id !== selected.local) return null;
  if (!local.mutable) return "readonly";
  if (local.role === "parameter") {
    for (let position = 0; position < body.params.length; ++position) {
      if (!read.admit(1, 0)) return null;
      const formal = body.params[position];
      if (formal?.local !== selected.local) continue;
      return formal.passing === "byref-readonly" || formal.passing === "borrow-shared" ? "readonly" : "mutable";
    }
    return null;
  }
  return "mutable";
};

export const checkedReferenceArgumentViewOf: CheckedReferenceArgumentViewOf = (site, read) => {
  if (!read.admit(1, 0) || site.argument.body !== site.body.body || site.endpoint.role !== "api-body"
    || site.endpoint.body === null || site.formal.passing !== "by-value" || site.formal.kind === "rest"
    || !Number.isSafeInteger(site.ordinal) || site.ordinal < 0 || Object.is(site.ordinal, -0)) return null;
  const original = read.nodeOf({ kind: "body", value: site.argument });
  if (original?.id !== site.argument.node) return null;
  const argument = admittedOperand(original, read.admit);
  if (argument?.kind !== "Identifier" && argument?.kind !== "PropertyAccessExpression" || argument.tsonic.role !== "value"
    || argument.kind === "Identifier" && argument.tsonic.resolution.kind !== "local"
    || argument.tsonic.value.views.read.kind !== "available" || argument.tsonic.value.views.read.value !== site.caller
    || !read.admit(1, 0)) return null;
  const caller = heldObjectOperand(site.body, argument, read, (holding, container) => {
    const memberOwner = holding.declaration;
    if (holding.receiver !== site.caller || container.kind !== "TypeLiteral") return null;
    return referenceSurface(memberOwner, container, site.caller, read);
  });
  if (caller === null || !read.admit(1, 0)) return null;
  const callable = read.itemOf(site.endpoint.declaration);
  if (callable?.kind !== "FunctionDeclaration" || callable.tsonic.definition !== site.endpoint.declaration
    || callable.tsonic.body !== site.endpoint.body) return null;
  let endpoint = false;
  for (let position = 0; position < callable.tsonic.signatures.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    const offered = callable.tsonic.signatures[position];
    if (offered?.role === "api-body" && offered.declaration === site.endpoint.declaration
      && offered.signature === site.endpoint.signature && offered.body === site.endpoint.body) {
      endpoint = true;
      break;
    }
  }
  if (!endpoint || !read.admit(1, 0)) return null;
  const header = callable.parameters.nodes[site.ordinal];
  const declaration = site.formal.declaration;
  if (declaration === null) return null;
  const parameter = read.itemOf(declaration);
  if (header === undefined || parameter !== header || parameter.parent !== callable.id || parameter.tsonic.parent !== site.endpoint.declaration
    || parameter.tsonic.declaration.kind !== "local" || parameter.tsonic.declaration.local.body !== site.endpoint.body
    || parameter.dotDotDotToken !== null || parameter.tsonic.declaredType.kind !== "available"
    || parameter.tsonic.declaredType.value !== site.formal.type) return null;
  const passing = parameter.tsonic.core.argumentPassing;
  if (passing.kind !== "available" || passing.value !== null && (passing.value.role !== "declaration" || passing.value.mode !== "by-value")
    || !read.admit(1, 0)) return null;
  const formal = objectAnnotation(parameter.type, site.formal.type, read, "storage", () => read.typeOf(site.formal.type), (syntax, alias) =>
    syntax.kind === "TypeLiteral" ? referenceSurface(alias?.tsonic.definition ?? declaration, syntax, site.formal.type, read) : null);
  if (formal == null || !read.admit(1, 4)) return null;
  const fields: ReferenceArgumentField[] = [];
  const result: ReferenceArgumentView = { caller: site.caller, formal: site.formal.type, fields };
  const pending: ReferenceFrame[] = [{ caller, formal, parent: null, callerAlias: null, formalAlias: null, position: 0 }];
  let callerAliases: Set<ObjectAlias> | null = null;
  let formalAliases: Set<ObjectAlias> | null = null;
  while (pending.length !== 0) {
    if (!read.admit(1, 0)) return null;
    const frame = pending[pending.length - 1];
    if (frame === undefined || frame.caller.members.length !== frame.formal.members.length) return null;
    if (frame.position === frame.caller.members.length) {
      if (frame.callerAlias !== null) {
        if (!read.admit(1, 0)) return null;
        callerAliases?.delete(frame.callerAlias);
      }
      if (frame.formalAlias !== null) {
        if (!read.admit(1, 0)) return null;
        formalAliases?.delete(frame.formalAlias);
      }
      pending.pop();
      continue;
    }
    const argumentMember = frame.caller.members[frame.position];
    const formalMember = frame.formal.members[frame.position];
    frame.position += 1;
    if (argumentMember === undefined || formalMember === undefined || argumentMember.key.kind === "symbol" || formalMember.key.kind === "symbol"
      || argumentMember.readonly !== formalMember.readonly || argumentMember.optional !== formalMember.optional
      || compareAdmittedMemberKeys(argumentMember.key, formalMember.key, work => read.admit(work, 0)) !== 0) return null;
    const source = referenceField(frame.caller, argumentMember, read);
    if (source === null) return null;
    const destination = referenceField(frame.formal, formalMember, read);
    if (destination === null || (source.nested === null) !== (destination.nested === null)) return null;
    if (source.nested === null || destination.nested === null) {
      if (source.type !== destination.type || !read.admit(1, 0)) return null;
      const type = read.typeOf(source.type);
      if (type?.kind === "optional" ? !read.admit(1, 0) || !nativeLeaf(read.typeOf(type.value)) : !nativeLeaf(type)) return null;
    } else {
      if (source.nested.container.kind !== "TypeLiteral" || destination.nested.container.kind !== "TypeLiteral"
        || (source.nested.presence === null) !== (destination.nested.presence === null)) return null;
      const callerAlias = source.nested.alias;
      const formalAlias = destination.nested.alias;
      if (callerAlias !== null) {
        callerAliases = enterReferenceAlias(callerAlias, callerAliases, read.admit);
        if (callerAliases === null) return null;
      }
      if (formalAlias !== null) {
        formalAliases = enterReferenceAlias(formalAlias, formalAliases, read.admit);
        if (formalAliases === null) return null;
      }
      const caller = referenceSurface(callerAlias?.tsonic.definition ?? source.declaration, source.nested.container, source.nested.type, read);
      if (caller === null) return null;
      const formal = referenceSurface(formalAlias?.tsonic.definition ?? destination.declaration,
        destination.nested.container, destination.nested.type, read);
      if (formal === null || !read.admit(1, 1)) return null;
      pending.push({ caller, formal, parent: fields.length, callerAlias, formalAlias, position: 0 });
    }
    if (!read.admit(1, 1)) return null;
    fields.push({ parent: frame.parent, caller: source.declaration, formal: destination.declaration,
      callerType: source.type, formalType: destination.type });
  }
  return result;
};

function checkedWrittenBindingKey(written: PropertyName<CheckedPhase>): MemberKey | null {
  if ((!isStaticTextPropertyName(written) && written.kind !== "NumericLiteral") || written.tsonic.role !== "property-name") return null;
  const key = written.tsonic.key;
  if (key.kind !== "available") return null;
  return written.kind === "NumericLiteral" ? key.value.kind === "number" ? key.value : null
    : key.value.kind === "text" && key.value.value === written.text ? key.value : null;
}

export const checkedBindingKeyOf: CheckedBindingKeyOf = element => {
  if (element.name?.kind !== "Identifier" || element.dotDotDotToken !== null) return null;
  return element.propertyName === null ? { kind: "text", value: element.name.text } : checkedWrittenBindingKey(element.propertyName);
};

export const checkedFieldKeyOf: CheckedFieldKeyOf = (field, admit) => {
  if (!admit(1, 0)) return null;
  const name = field.name;
  if (name.kind === "PrivateIdentifier") {
    if (!admit(2, 0)) return null;
    const owner = field.tsonic.parent;
    if (owner === null) return null;
    const text = name.text;
    return admit(owner.length + text.length, 1) ? { kind: "private", owner, name: text } : null;
  }
  if (isStaticTextPropertyName(name)) {
    if (!admit(1, 1)) return null;
    const text = name.text;
    return admit(text.length, 0) ? { kind: "text", value: text } : null;
  }
  if (!admit(1, 0)) return null;
  if (name.kind === "ComputedPropertyName") return name.tsonic.key.kind === "available" ? name.tsonic.key.value : null;
  return checkedWrittenBindingKey(name);
};

export const checkedSourceBindingFieldOf: CheckedSourceBindingFieldOf = (body, element, key, definition, read) => {
  const { nodeOf, admit } = read;
  const occurrence = { body: body.body, node: element.id };
  if (!admit(1, 0) || nodeOf({ kind: "body", value: occurrence }) !== element || element.parent === null
    || element.name?.kind !== "Identifier" || element.dotDotDotToken !== null || key.kind === "symbol") return null;
  const keyWork = (work: number) => admit(work, 0);
  if (element.propertyName === null) {
    if (key.kind !== "text" || !matchesStaticTextPropertyName(element.name, key.value, admit)) return null;
  } else {
    const selector = checkedWrittenBindingKey(element.propertyName);
    if (selector === null || compareAdmittedMemberKeys(key, selector, keyWork) !== 0) return null;
  }
  const pattern = nodeOf({ kind: "body", value: { body: body.body, node: element.parent } });
  if (pattern?.kind !== "ObjectBindingPattern" || pattern.parent === null || !admit(1, 0)) return null;
  const owner = nodeOf({ kind: "body", value: { body: body.body, node: pattern.parent } });
  if (owner?.kind !== "VariableDeclaration" || owner.name !== pattern || owner.initializer === null) return null;
  const receiver = admittedOperand(owner.initializer, admit);
  if (receiver === null) return null;
  const select: ObjectOperandSelection<SourceObjectField> = (holding, container, parent) => {
    const memberOwner = holding.declaration;
    if (!admit(1, 0)) return null;
    return qualifiedSourceField(memberOwner, container, definition, read, (field, inheritedFrom) => {
      if (key.kind === "text") {
        if (!matchesStaticTextPropertyName(field.name, key.value, admit)) return null;
      } else {
        if (field.name.kind !== "NumericLiteral" || !admit(1, 0)) return null;
        const type = read.typeOf(holding.receiver);
        const member = type?.kind === "shape" ? findMemberByKey(type.members, key, keyWork) : null;
        if (member?.kind !== "property" || member.read === null || !directOrigin(member.origins, definition)
          || !directOrigin(member.readOrigins, definition)) return null;
      }
      const value = fieldValue(field, read);
      return value === undefined || !admit(0, 1) ? null
        : { ...holding, container: container.kind === "TypeLiteral" ? "structural" : "nominal", ...(inheritedFrom === undefined ? null : { inheritedFrom }), occurrence,
          field: definition, parent, requiredReference: value?.presence === null ? value.type : null, presence: value?.presence ?? null };
    });
  };
  return heldObjectOperand(body, receiver, read, select);
};

export const checkedMemberKeyOf: CheckedMemberKeyOf = access => access.kind === "ElementAccessExpression" ? "key" in access.tsonic ? access.tsonic.key : null
  : access.name.tsonic.role === "property-name" && access.name.tsonic.key.kind === "available"
    ? access.name.tsonic.key.value : null;

export const checkedMemberStorageOf: CheckedMemberStorageOf = access => {
  const target = access.tsonic;
  if (target.role !== "assignment-target" || target.place.kind !== "available" || access.questionDotToken !== null) return null;
  const { base, step, read, write } = target.place.value;
  if (base.kind !== "receiver" || base.node !== access.expression.id || write.kind !== "available" || write.value === null) return null;
  const key = checkedMemberKeyOf(access);
  if (access.kind === "ElementAccessExpression" && key === null) {
    if (step?.kind !== "index" || step.expression !== access.argumentExpression.id) return null;
  } else {
    if (step?.kind !== "member" || key === null || compareMemberKeys(step.key, key) !== 0) return null;
  }
  return target.access === "read-write"
    ? read.kind === "available" ? { read: read.value, write: write.value } : null
    : read.kind === "unavailable" && read.reason === "not-provided" ? { read: null, write: write.value } : null;
};

export const sameCheckedMemberTarget: SameCheckedMemberTarget = (receiver, target, access, admit) => {
  if (target === access) return target.base.kind === "receiver" && target.base.node === receiver
    && (target.step?.kind === "member" || target.step?.kind === "index")
    && target.write.kind === "available" && target.write.value !== null
    && (target.read.kind === "available" || target.read.reason === "not-provided");
  if (!admit(8)) return false;
  const { base, step, read, write } = target;
  const actual = access.step;
  if (base.kind !== "receiver" || base.node !== receiver || access.base.kind !== "receiver" || access.base.node !== receiver
    || write.kind !== "available" || access.write.kind !== "available" || write.value === null || write.value !== access.write.value
    || (read.kind === "available" ? access.read.kind !== "available" || read.value !== access.read.value
      : access.read.kind !== "unavailable" || read.reason !== "not-provided" || access.read.reason !== "not-provided")) return false;
  if (step?.kind === "index") return actual?.kind === "index" && actual.expression === step.expression;
  if (step?.kind !== "member" || actual?.kind !== "member" || compareAdmittedMemberKeys(step.key, actual.key, admit) !== 0
    || step.initialization !== actual.initialization || step.origins.length !== actual.origins.length) return false;
  for (let position = 0; position < step.origins.length; position += 1) {
    if (!admit(1)) return false;
    const left = step.origins[position];
    const right = actual.origins[position];
    if (left === undefined || right === undefined || !sameAdmittedMemberOrigin(left, right, admit)) return false;
  }
  return true;
};

export const checkedVariableStorageOf: CheckedVariableStorageOf = declaration => {
  if (!("inferredTypeBound" in declaration.tsonic)) return null;
  const { declaredType, inferredTypeBound } = declaration.tsonic;
  if (declaredType.kind !== "available") return null;
  if (declaredType.value !== null) return declaredType.value;
  return inferredTypeBound?.kind === "available"
    ? typeof inferredTypeBound.value === "number" ? inferredTypeBound.value : inferredTypeBound.value.type : null;
};

export function immutableDeclarationListOf(declaration: VariableDeclaration<CheckedPhase>,
  parentOf: (node: HirNode) => HirNode | null): VariableDeclarationList<CheckedPhase> | null {
  const parent = parentOf(declaration);
  return parent?.kind === "VariableDeclarationList" && parent.flags.includes("Const") ? parent : null;
}

export const checkedIterationOwnerOf: CheckedIterationOwnerOf = (declaration, local, nodeOf, admit) => {
  const absent = { kind: "complete", value: null } satisfies { kind: "complete"; value: null };
  const first = admit();
  if (first !== null) return { kind: "resource-stop", stop: first };
  const parent = declaration.parent;
  const checked = declaration.tsonic;
  if (parent === null || declaration.initializer !== null || !("declaration" in checked) || checked.declaration.kind !== "local"
    || checked.declaration.local.body !== local.body || checked.declaration.local.local !== local.local) return absent;
  const listStop = admit();
  if (listStop !== null) return { kind: "resource-stop", stop: listStop };
  const list = nodeOf({ kind: "body", value: { body: local.body, node: parent } });
  if (list?.kind !== "VariableDeclarationList" || list.id !== parent) return absent;
  const slotStop = admit();
  if (slotStop !== null) return { kind: "resource-stop", stop: slotStop };
  const statements = list.declarations.nodes;
  const loopId = list.parent;
  if (statements.length !== 1 || statements[0] !== declaration || loopId === null) return absent;
  const ownerStop = admit();
  if (ownerStop !== null) return { kind: "resource-stop", stop: ownerStop };
  const loop = nodeOf({ kind: "body", value: { body: local.body, node: loopId } });
  return { kind: "complete", value: (loop?.kind === "ForOfStatement" || loop?.kind === "ForInStatement")
    && loop.id === loopId && loop.awaitModifier === null && loop.initializer === list ? loop : null };
};

export function isQualifiedInitializerRoot(declaration: VariableDeclaration<CheckedPhase>, body: BodyId, root: BodyRoot<CheckedPhase>,
  nodeOf: (reference: SourceNodeRef) => HirNode | null): boolean {
  return declaration.initializer === root && nodeOf({ kind: "body", value: { body, node: root.id } }) === root;
}

export const checkedImmutableInitializerOf: CheckedImmutableInitializerOf = (deps, item) => {
  const absent: { readonly kind: "complete"; readonly value: null } = { kind: "complete", value: null };
  let stop = deps.admit(1, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const owner = item.owner;
  stop = deps.admit(1 + owner.length, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const declaration = deps.nodeOf({ kind: "item", value: item });
  if (declaration?.kind !== "VariableDeclaration" || declaration.id !== item.node) return absent;
  const facts = declaration.tsonic;
  if (!("declaration" in facts)) return absent;
  const target = facts.declaration;
  if (target.kind !== "definition" || target.definition !== owner) return absent;
  stop = deps.admit(2, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const list = immutableDeclarationListOf(declaration, deps.parentOf);
  if (list === null) return absent;
  stop = deps.admit(1, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const statement = deps.parentOf(list);
  if (statement?.kind !== "VariableStatement") return absent;
  stop = deps.admit(1, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const module = deps.parentOf(statement);
  if (module?.kind !== "SourceFile" || module.tsonic.definition !== facts.parent) return absent;
  const namespace = module.origin.module;
  if (namespace !== declaration.origin.module) return absent;
  stop = deps.admit(1, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const initializer = facts.initializer;
  if (initializer === null) return absent;
  stop = deps.admit(1 + owner.length + initializer.length, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  if (initializer !== encodeBodyId({ owner, role: "initializer", ordinal: 0 })) return absent;
  stop = deps.admit(1 + initializer.length, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const body = deps.bodyOf(initializer);
  if (body?.body !== initializer || body.owner !== owner) return absent;
  stop = deps.admit(2 + initializer.length, 0);
  if (stop !== null) return { kind: "resource-stop", stop };
  const root = body.root;
  if (root.parent !== declaration.id || root.origin.module !== namespace
    || !isQualifiedInitializerRoot(declaration, initializer, root, deps.nodeOf)) return absent;
  stop = deps.admit(0, 1);
  return stop === null ? { kind: "complete", value: { declaration, body } }
    : { kind: "resource-stop", stop };
};

export const writableRootStorageOf: WritableRootStorageOf = (place, resolution) => {
  if (place.kind !== "available" || place.value === null || place.value.step !== null || place.value.base.kind !== "root"
    || place.value.write.kind !== "available" || place.value.write.value === null) return null;
  const root = place.value.base.resolution;
  if (resolution.kind === "local" && root.kind === "local") {
    if (root.local.body !== resolution.local.body || root.local.local !== resolution.local.local) return null;
  } else if (resolution.kind === "declarations" && root.kind === "declarations") {
    if (resolution.definitions.length !== 1 || resolution.definitions[0] === undefined || root.definitions.length !== 1
      || root.definitions[0] !== resolution.definitions[0]) return null;
  } else return null;
  return place.value.write.value;
};

export const readWriteRootStorageOf: ReadWriteRootStorageOf = (place, resolution) => {
  const selected = writableRootStorageOf(place, resolution);
  return selected !== null && place.kind === "available" && place.value !== null && place.value.read.kind === "available"
    && place.value.read.value === selected ? selected : null;
};

export const visitCheckedChoice: VisitCheckedChoice = (term, bases, typeOf, admit, visit) => {
  let consumedSingleton = false;
  return visitNativeSum(term, typeOf, admit, (member, arm, family) => {
    if (family !== "numeric") return visit(member, arm, family);
    if (arm.kind !== "primitive" || consumedSingleton) return "unavailable";
    let category: CheckedNumericBase["base"] | null = null;
    for (let index = 0; index < bases.length; index++) {
      if (!admit(2, 0)) return "resource-stop";
      const base = bases[index];
      if (base === undefined) return "unavailable";
      if (bases.length === 1) consumedSingleton = true;
      else if (base.primitive !== arm.primitive) continue;
      if (category !== null && category !== base.base) return "unavailable";
      category = base.base;
    }
    return category === null ? "unavailable" : visit(member, arm, category);
  });
};

export const checkedGuardedReadOf: CheckedGuardedReadOf = (body, node, storage, read) => {
  const name = node.tsonic;
  if (name.role !== "value" || name.resolution.kind !== "local" || name.guards === undefined
    || name.value.views.read.kind !== "available" || !read.admit(4 + body.body.length, 1)
    || read.nodeOf({ kind: "body", value: { body: body.body, node: node.id } }) !== node) return null;
  const absent = (operand: HirNode) => operand.kind === "NullKeyword" ||
    operand.kind === "Identifier" && operand.tsonic.role === "value" && operand.tsonic.resolution.kind === "intrinsic-value";
  let absence = true;
  let required: string | null = null;
  let excluded: Set<string> | null = null;
  let excludedClasses: Set<DefId> | null = null;
  let numeric: readonly CheckedNumericBase[] | null = null;
  let predicate: NodeRef | null = null;
  for (let index = 0; index < name.guards.length; index += 1) {
    if (!read.admit(4, 1)) return null;
    const edge = name.guards[index];
    if (edge === undefined) return null;
    const at = { body: body.body, node: edge.predicate };
    const condition = read.nodeOf({ kind: "body", value: at });
    if (condition?.kind !== "BinaryExpression") return null;
    const classTest = condition.operatorToken.kind === "InstanceOfKeyword";
    if (!classTest && condition.operatorToken.kind !== "EqualsEqualsEqualsToken"
      && condition.operatorToken.kind !== "ExclamationEqualsEqualsToken") return null;
    const equal = (condition.operatorToken.kind === "EqualsEqualsEqualsToken") === edge.assumed;
    const { left, right } = condition;
    const query = left.kind === "TypeOfExpression" && right.kind === "StringLiteral" ? left
      : right.kind === "TypeOfExpression" && left.kind === "StringLiteral" ? right : null;
    const subject = classTest ? left : query !== null ? query.expression : absent(left) ? right : absent(right) ? left : null;
    if (subject?.kind !== "Identifier" || subject.tsonic.role !== "value" || subject.tsonic.resolution.kind !== "local"
      || subject.tsonic.resolution.local.body !== name.resolution.local.body || subject.tsonic.resolution.local.local !== name.resolution.local.local)
      return null;
    if (classTest) {
      const selected = checkedClassTestOf(at, read);
      if (selected === null || selected.operand !== subject.id || !read.admit(2 + selected.target.owner.length, 1)) return null;
      if (edge.assumed) {
        const result = name.value.views.read.value;
        const instance = read.typeOf(result);
        const from = read.typeOf(storage);
        const source = from?.kind === "optional" && read.admit(1, 0) ? read.typeOf(from.value) : from;
        return source?.kind === "union" && instance?.kind === "declared" && instance.facet === "instance"
          && instance.definition === selected.target.owner ? { predicate: at, result } : null;
      }
      if (excludedClasses === null && !read.admit(1, 1)) return null;
      (excludedClasses ??= new Set()).add(selected.target.owner);
    } else if (query === null) {
      if (equal) return null;
      absence = false;
    } else {
      const label = query === left ? right : left;
      if (label.kind !== "StringLiteral") return null;
      const category = label.text;
      if (!read.admit(1 + category.length, 0)) return null;
      absence &&= (category === "object") === equal;
      if (equal) {
        if (required !== null && category !== required) return null;
        required = category;
      } else {
        if (!read.admit(1, excluded === null ? 2 : 1)) return null;
        (excluded ??= new Set()).add(category);
      }
      if (numeric === null || numeric.length === 0) numeric = query.tsonic.numericBases;
    }
    predicate ??= at;
  }
  if (predicate === null) return null;
  const source = read.typeOf(storage);
  if (source === undefined) return null;
  const typeOf = (type: TyId) => read.admit(1, 0) ? read.typeOf(type) ?? null : null;
  const payload = source.kind === "optional" ? typeOf(source.value) : source;
  if (payload === null) return null;
  const actual = name.value.views.read.value;
  if (payload.kind === "union" && source.kind === "optional" && source.value === actual && !absence
    && excludedClasses === null && excluded === null && required === null)
    return read.admit(1, 1) ? { predicate, result: actual } : null;
  if (payload.kind === "union" && (source.kind !== "optional" || source.value !== actual)) {
    const result = typeOf(actual);
    if (result === null) return null;
    const optional = source.kind === "optional" && absence;
    if (optional !== (result.kind === "optional")) return null;
    const expected = result.kind === "optional" ? result.value : actual;
    const narrowed = result.kind === "optional" ? typeOf(expected) : result;
    if (narrowed === null) return null;
    let remaining: Set<TyId> | null = null;
    if (narrowed.kind === "union") {
      if (!read.admit(1, 1)) return null;
      const cases = new Set<TyId>();
      const target = visitNativeSum(narrowed, read.typeOf, read.admit, member => {
        if (!read.admit(1, 1)) return "resource-stop";
        if (cases.has(member)) return "unavailable";
        cases.add(member);
        return "continue";
      });
      if (target === "resource-stop" || target === "unavailable") return null;
      remaining = cases;
    }
    let selected: TyId | null = null;
    const visited = visitCheckedChoice(payload, numeric ?? [], read.typeOf, read.admit, (member, arm, category) => {
      if (required !== null && category !== required || excluded?.has(category)) return "continue";
      if (excludedClasses !== null && arm.kind === "declared" && arm.facet === "instance") {
        if (!read.admit(1 + arm.definition.length, 0)) return "resource-stop";
        if (excludedClasses.has(arm.definition)) return "continue";
      }
      if (remaining !== null) {
        if (!remaining.delete(member)) return "unavailable";
      } else {
        const numericView = !optional && arm.kind === "primitive" && (category === "number" && narrowed.kind === "primitive"
          && narrowed.primitive === "float64" || category === "bigint" && narrowed.kind === "intrinsic" && narrowed.intrinsic === "bigint");
        if (selected !== null || member !== expected && !numericView) return "unavailable";
      }
      selected = member;
      return "continue";
    });
    if (visited === "resource-stop") return null;
    if (visited !== "unavailable" && selected !== null && (remaining === null || remaining.size === 0))
      return read.admit(1, 1) ? { predicate, result: remaining === null && !optional ? selected : actual } : null;
  }
  if (source.kind !== "optional" || absence) return null;
  const domain = optionalValueDomainOf(source, type => type === source.value ? payload : typeOf(type), read.admit);
  return domain.kind === "optional-value" && read.admit(1, 1) ? { predicate, result: domain.present } : null;
};
