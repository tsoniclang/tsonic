import type { Result, UnitRequest, UnitResult } from "../diag/contract.js";
import type { DefId, NodeId, SigId, TyId } from "../ids/contract.js";
import { admitTypePublicationStep, compareAdmittedMemberKeys, compareIndexSignatures, internType, memberTypeRequestData, projectBindingScope,
  readSignature, readType, refuseTypeConstruction, rigidBindings, signatureRequestData,
  substitute, substituteSignature, typePublicationRefusalOf, verifyBindings, viewTypes } from "../ir-types/index.js";
import type { AccessorCorrespondence, BindingVector, CheckedClassDescription, CheckedInterfaceDescription, ConstructorCorrespondence,
  Member, MemberInventory, MemberInventoryEntry, MemberKey, MemberOrigin, MemberTypeAccess, MemberTypes, MemberUnavailableReason,
  Signature, SignatureRequest, TypeBinding, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import type { HirCallableEndpoint, HirNode } from "../ir-hir/contract.js";
import type { DeclsDeps, MemberQualificationDeps, MembersOf, MemberTypeOf, QualifyAccessorArm, QualifyIteratorCall } from "./contract.js";
import { findAscending, finishTypeTransform, moduleOf } from "./signatures.js";

type DeclaredType = Extract<TypeTerm, { readonly kind: "merged-interface" | "declared" }>;
type NominalType = DeclaredType | Extract<TypeTerm, { readonly kind: "self" }>;
type BoundDescription = { readonly description: CheckedClassDescription | CheckedInterfaceDescription; readonly bindings: BindingVector };

function ready<Value>(value: Value): Result<Value> { return { kind: "ok", value, diagnostics: [] }; }

function settle<Value>(result: Result<Value>): { readonly kind: "done"; readonly value: UnitResult<Value> } {
  return { kind: "done", value: result.kind === "refused" ? result : { ...result,
    positions: [{ position: { kind: "result" }, error: null }], emissions: [] } };
}

function interfaceBindings(deps: DeclsDeps, term: DeclaredType, unit: UnitRequest): Result<BoundDescription> {
  const first = term.kind === "declared" ? term.definition : term.definitions[0];
  const selected = first === undefined ? null : deps.interfaceDescriptionOf(first);
  if (selected === null) throw new TypeError("decls: an interface application must retain its actual checked description");
  const { group, recipe } = selected;
  const admit = (): Result<never> | null => {
    const stop = admitTypePublicationStep(deps.typeWork);
    return stop === null ? null : refuseTypeConstruction(deps.typeWork, stop, recipe.origin, unit);
  };
  const count = term.kind === "declared" ? 1 : term.definitions.length;
  if (group.definitions.length !== count || group.slots.length !== term.arguments.length)
    throw new TypeError("decls: an interface application must match its complete declaration and slot inventory");
  for (let position = 0; position < group.definitions.length; ++position) {
    const stop = admit();
    if (stop !== null) return stop;
    if ((term.kind === "declared" ? term.definition : term.definitions[position]) !== group.definitions[position])
      throw new TypeError("decls: an interface application cannot borrow a different declaration group");
  }
  return bindInterfaceSlots(selected, position => term.arguments[position], admit);
}

function bindInterfaceSlots(selected: CheckedInterfaceDescription, argumentAt: (position: number) => TyId | undefined,
  admit: () => Result<never> | null): Result<BoundDescription> {
  const { group } = selected;
  const classBindings: TypeBinding[] = [];
  const capturedBindings: TypeBinding[] = [];
  for (let position = 0; position < group.slots.length; ++position) {
    const stop = admit();
    if (stop !== null) return stop;
    const slot = group.slots[position];
    const type = argumentAt(position);
    if (slot === undefined || type === undefined) throw new TypeError("decls: a merged application retains each actual binding slot");
    const bindings = slot.scope === "local" ? classBindings : capturedBindings;
    for (let index = 0; index < slot.parameters.length; ++index) {
      const paid = admit();
      if (paid !== null) return paid;
      const parameter = slot.parameters[index];
      if (parameter === undefined) throw new TypeError("decls: each merged binding slot retains every actual parameter");
      bindings.push({ kind: "bound", parameter, type });
    }
  }
  return ready({ description: selected, bindings: { classBindings, capturedBindings, methodBindings: [], selfBindings: [] } });
}

function descriptionBindings(deps: DeclsDeps, receiver: TyId, term: NominalType, unit: UnitRequest): Result<BoundDescription> {
  if (term.kind === "merged-interface") return interfaceBindings(deps, term, unit);
  const definition = term.kind === "self" ? term.owner : term.definition;
  const facet = term.kind === "self" ? "instance" : term.facet;
  const selected = deps.classDescriptionOf(definition, facet);
  if (selected === null) {
    if (term.kind === "self" || facet !== "instance") throw new TypeError("decls: a class receiver requires its actual retained description");
    return interfaceBindings(deps, term, unit);
  }
  if (term.kind === "self") {
    const reached = admitTypePublicationStep(deps.typeWork, 1 + definition.length);
    if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, selected.recipe.origin, unit);
    const scope = deps.bindingScopeOf(definition);
    const count = scope.classParameters.length + scope.capturedParameters.length + scope.selfOwners.length;
    const retained = admitTypePublicationStep(deps.typeWork, 2 + count + scope.classParameters.length, 6 + count);
    if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, selected.recipe.origin, unit);
    if (selected.definition !== definition || selected.facet !== "instance" || scope.methodParameters.length !== 0
      || scope.selfOwners.at(-1) !== definition || selected.parameters.length !== scope.classParameters.length
      || selected.parameters.some((parameter, position) => parameter !== scope.classParameters[position]))
      throw new TypeError("decls: a lexical receiver must retain its actual class and rigid source binding scope");
    return ready({ description: selected, bindings: rigidBindings(scope) });
  }
  const reserve = admitTypePublicationStep(deps.typeWork, 1, term.facet === "instance" ? 5 : 2);
  if (reserve !== null) return refuseTypeConstruction(deps.typeWork, reserve, selected.recipe.origin, unit);
  if (selected.definition !== term.definition || selected.facet !== term.facet || selected.parameters.length !== term.arguments.length
    || term.facet === "value" && selected.parameters.length !== 0)
    throw new TypeError("decls: a class description must match its actual receiver and facet");
  const classBindings: TypeBinding[] = [];
  for (let position = 0; position < term.arguments.length; ++position) {
    const next = admitTypePublicationStep(deps.typeWork, 2, 1);
    if (next !== null) return refuseTypeConstruction(deps.typeWork, next, selected.recipe.origin, unit);
    const parameter = selected.parameters[position];
    const type = term.arguments[position];
    if (parameter === undefined || type === undefined) throw new TypeError("decls: a class description must retain every actual argument");
    classBindings.push({ kind: "bound", parameter, type });
  }
  return ready({ description: selected, bindings: { classBindings, capturedBindings: [], methodBindings: [],
    selfBindings: term.facet === "instance" ? [{ kind: "bound", owner: term.definition, type: receiver }] : [] } });
}

function selectMemberTypes(access: MemberTypeAccess, type: (role: "read" | "write") => TyId | null): MemberTypes {
  if (access === "read") return { access, read: type("read") };
  if (access === "write") return { access, write: type("write") };
  return { access, read: type("read"), write: type("write") };
}

function bindMemberValues(deps: DeclsDeps, values: MemberTypes, selected: BoundDescription,
  unit: UnitRequest): Result<MemberTypes> {
  const read = values.access === "write" ? null : values.read;
  const write = values.access === "read" ? null : values.write;
  const roots: TyId[] = [];
  if (read !== null) roots.push(read);
  if (write !== null && write !== read) roots.push(write);
  const result = finishTypeTransform(deps, substitute(deps.types, roots, selected.bindings, deps.typeExpansion, deps.typeWork),
    selected.description.recipe.origin, unit);
  if (result.kind === "refused") return result;
  const at = (position: number): TyId => {
    const value = result.value[position];
    if (value === undefined) throw new TypeError("decls: an actual member value must retain its bound type");
    return value;
  };
  return ready(selectMemberTypes(values.access, role => role === "read" ? read === null ? null : at(0)
    : write === null ? null : at(read === null || read === write ? 0 : 1)));
}

function declarationNode(deps: DeclsDeps, declaration: DefId, unit: UnitRequest): HirNode {
  const checked = moduleOf(deps, declaration, unit);
  const entry = findAscending(checked.module.items, declaration, item => item.definition);
  const node = entry === undefined ? undefined : checked.nodes[entry.node];
  if (entry === undefined || node === undefined || node.id !== entry.node)
    throw new TypeError("decls: a member correspondence requires its actual checked declaration");
  return node;
}

export const qualifyAccessorArm: QualifyAccessorArm = (input, selection, unit) => {
  const deps = input.declarations;
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const stopped = (stop: NonNullable<ReturnType<typeof admit>>) => {
    const prior = typePublicationRefusalOf(deps.typeWork);
    return prior?.kind === "refused" ? prior : refuseTypeConstruction(deps.typeWork, stop, selection.origin, unit);
  };
  const first = admit(1, 1);
  if (first !== null) return stopped(first);
  const { occurrence, operand, access, role } = selection;
  const sourceWork = admit(2 + occurrence.body.length + operand.body.length, 1);
  if (sourceWork !== null) return stopped(sourceWork);
  const node = input.nodeOf({ kind: "body", value: occurrence });
  if (node?.kind !== "PropertyAccessExpression" || node.id !== occurrence.node || node.origin !== selection.origin
    || occurrence.body !== operand.body || (role === "getter" ? access === "write" : access === "read"))
    throw new TypeError("decls: an accessor needs the exact checked occurrence and reached role");
  const receiverWork = admit(1, 1);
  if (receiverWork !== null) return stopped(receiverWork);
  const receiver = input.nodeOf({ kind: "body", value: operand });
  if (receiver === null || receiver.id !== operand.node || node.expression !== receiver || node.questionDotToken !== null)
    throw new TypeError("decls: an accessor needs its actual original receiver operand");
  const selectorWork = admit(3);
  if (selectorWork !== null) return stopped(selectorWork);
  const checked = node.tsonic;
  if (access === "read" ? checked.role !== "value" : checked.role !== "assignment-target" || checked.access !== access)
    throw new TypeError("decls: an accessor cannot borrow a different checked access mode");
  const name = node.name;
  const named = name.kind === "Identifier" ? name.tsonic : null;
  const nameKey = named?.role === "property-name" ? named.key : null;
  if (nameKey?.kind !== "available")
    throw new TypeError("decls: an accessor requires its actual checked member selector");
  const key = selection.key;
  const checkSelector = (actual: MemberKey): ReturnType<typeof admit> => {
    let stop: ReturnType<typeof admit> = null;
    const compare = compareAdmittedMemberKeys(actual, key, work => { stop ??= admit(work); return stop === null; });
    if (compare === null) return stop;
    if (compare !== 0) throw new TypeError("decls: an accessor cannot borrow another member's selector");
    return null;
  };
  const selector = checkSelector(nameKey.value);
  if (selector !== null) return stopped(selector);
  const armWork = admit(2);
  if (armWork !== null) return stopped(armWork);
  let originals: readonly MemberOrigin[];
  if (role === "getter") {
    const origins = checked.role === "value" || checked.role === "assignment-target" ? checked.origins : null;
    if (origins?.kind !== "available")
      throw new TypeError("decls: a getter needs the original checked read declaration");
    originals = origins.value;
  } else {
    const place = checked.role === "assignment-target" ? checked.place : null;
    if (place?.kind !== "available")
      throw new TypeError("decls: a setter needs the original checked write declaration");
    const { base, step } = place.value;
    if (base.kind !== "receiver" || base.node !== operand.node || step?.kind !== "member")
      throw new TypeError("decls: a setter needs the actual checked receiver and member step");
    const stepWork = admit(2);
    if (stepWork !== null) return stopped(stepWork);
    const writeSelector = checkSelector(step.key);
    if (writeSelector !== null) return stopped(writeSelector);
    originals = step.origins;
  }
  const originalWork = admit();
  if (originalWork !== null) return stopped(originalWork);
  const actual = originals.length === 1 ? originals[0] : undefined;
  if (actual?.kind !== "declared") throw new TypeError("decls: an accessor needs one actual original declared arm");
  const definition = actual.declaration;
  const offeredOrigins = selection.origins;
  let found = false;
  for (let position = 0; position < offeredOrigins.length; ++position) {
    const row = admit();
    if (row !== null) return stopped(row);
    const offered = offeredOrigins[position];
    if (offered?.kind !== "declared") continue;
    const declared = offered.declaration;
    const originWork = admit(definition.length + declared.length);
    if (originWork !== null) return stopped(originWork);
    if (declared === definition) { found = true; break; }
  }
  if (!found) throw new TypeError("decls: an accessor arm must match its independently checked declaration");
  const declarationWork = admit(1 + definition.length, 1);
  if (declarationWork !== null) return stopped(declarationWork);
  const marker = input.protectionOf(definition);
  if (marker !== null) return ready({ kind: "protected", marker });
  const declarationRead = admit(1 + definition.length);
  if (declarationRead !== null) return stopped(declarationRead);
  const declarationRef = input.declarationSourceOf(definition);
  if (declarationRef?.kind !== "item" || declarationRef.value.owner !== definition)
    throw new TypeError("decls: an accessor needs its actual qualified declaration");
  const declaration = input.nodeOf(declarationRef);
  if (declaration === null || declaration.id !== declarationRef.value.node
    || declaration.kind !== (role === "getter" ? "GetAccessor" : "SetAccessor"))
    throw new TypeError("decls: an accessor needs its actual getter or setter declaration");
  const row = admit();
  if (row !== null) return stopped(row);
  const checkedDeclaration = declaration.tsonic;
  const endpoints = checkedDeclaration.signatures;
  const endpoint = endpoints.length === 1 ? endpoints[0] : undefined;
  const endpointRole = endpoint?.role;
  if (checkedDeclaration.definition !== definition || endpoint === undefined || endpoint.declaration !== definition
    || endpointRole === undefined || endpointRole === "advertised" || (endpointRole === "api-body") !== (endpoint.body !== null))
    throw new TypeError("decls: an accessor needs its actual single API endpoint");
  const bindingWork = admit(2);
  if (bindingWork !== null) return stopped(bindingWork);
  const receiverType = selection.receiver;
  const carrier = readType(deps.types, receiverType);
  if (carrier.kind !== "merged-interface" && carrier.kind !== "declared" && carrier.kind !== "self")
    throw new TypeError("decls: an accessor needs its actual nominal receiver application");
  const bound = descriptionBindings(deps, receiverType, carrier, unit);
  if (bound.kind === "refused") return bound;
  return bindNominalEndpoint(input, endpoint, declaration.parent, checkedDeclaration.parent, receiverType, bound.value, "accessor",
    admit, stopped, (request, qualifiedUnit) =>
      ready({ kind: "qualified", arm: { selection, endpoint, request, unit: qualifiedUnit } }));
};

function bindNominalEndpoint<Value, Marker>(input: MemberQualificationDeps<Marker>, endpoint: HirCallableEndpoint,
  parent: NodeId | null, declaringOwner: DefId | null, receiverType: TyId, bound: BoundDescription,
  role: "accessor" | "iterator method",
  admit: (work?: number, retained?: number) => TypePublicationStop | null, stopped: (stop: TypePublicationStop) => Result<never>,
  finish: (request: SignatureRequest, qualifiedUnit: UnitRequest) => Result<Value>): Result<Value> {
  const deps = input.declarations;
  const { declaration: definition, role: endpointRole } = endpoint;
  const scopeWork = admit(2 + definition.length);
  if (scopeWork !== null) return stopped(scopeWork);
  const scope = deps.bindingScopeOf(definition);
  let supplied = bound.bindings;
  if (supplied.selfBindings.length === 0 && scope.selfOwners.length !== 0) {
    const owner = declaringOwner;
    if (owner === null) throw new TypeError(`decls: an ${role} Self needs its actual declaring interface`);
    const ownerWork = admit(1 + owner.length);
    if (ownerWork !== null) return stopped(ownerWork);
    const ownerRef = input.declarationSourceOf(owner);
    const ownerRead = admit(1 + owner.length);
    if (ownerRead !== null) return stopped(ownerRead);
    if (ownerRef?.kind !== "item" || ownerRef.value.owner !== owner || ownerRef.value.node !== parent)
      throw new TypeError(`decls: an ${role} Self needs its actual declaring interface`);
    const interfaceNode = input.nodeOf(ownerRef);
    if (interfaceNode?.kind !== "InterfaceDeclaration" || interfaceNode.id !== ownerRef.value.node || interfaceNode.tsonic.definition !== owner)
      throw new TypeError(`decls: an ${role} Self needs its actual declaring interface`);
    let fragment = false;
    const description = bound.description;
    if ("group" in description) {
      const definitions = description.group.definitions;
      for (let position = 0; position < definitions.length; ++position) {
        const acquire = admit();
        if (acquire !== null) return stopped(acquire);
        const actual = definitions[position];
        if (actual === undefined) throw new TypeError(`decls: a merged ${role} must retain each actual receiver fragment`);
        const compare = admit(actual.length + owner.length);
        if (compare !== null) return stopped(compare);
        if (actual === owner) { fragment = true; break; }
      }
    }
    if (!fragment) throw new TypeError(`decls: an ${role} Self needs its actual receiver application at the declaring fragment`);
    const selfWork = admit(1, 3);
    if (selfWork !== null) return stopped(selfWork);
    supplied = { classBindings: supplied.classBindings, methodBindings: supplied.methodBindings, capturedBindings: supplied.capturedBindings,
      selfBindings: [{ kind: "bound", owner, type: receiverType }] };
  }
  const projected = projectBindingScope(supplied, scope, admit);
  if (projected.kind === "resource-stop") return stopped(projected.stop);
  const bindings = projected.value;
  if (bindings === null) throw new TypeError(`decls: an ${role} needs its actual receiver bindings in the selected declaration scope`);
  const bindingRows = bindings.classBindings.length + bindings.methodBindings.length + bindings.capturedBindings.length + bindings.selfBindings.length;
  const retain = admit(5 + definition.length + endpointRole.length + bindingRows, 15 + bindingRows);
  if (retain !== null) return stopped(retain);
  const verified = verifyBindings([{ vector: bindings, scope }], viewTypes(deps.types).terms.length, admit);
  if (verified.kind === "resource-stop") return stopped(verified.stop);
  if (verified.violations.length !== 0) throw new TypeError(`decls: an ${role} request needs its complete actual binding identity`);
  const request: SignatureRequest = { definition, endpoint: endpointRole, ordinal: 0, bindings: { kind: "instantiated", bindings } };
  const qualifiedUnit: UnitRequest = { query: "declaredSignatureOf", key: signatureRequestData(request) };
  return finish(request, qualifiedUnit);
}

export const qualifyIteratorCall: QualifyIteratorCall = (input, selection, unit) => {
  const deps = input.declarations;
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const stopped = (stop: TypePublicationStop) => {
    const prior = typePublicationRefusalOf(deps.typeWork);
    return prior?.kind === "refused" ? prior : refuseTypeConstruction(deps.typeWork, stop, selection.origin, unit);
  };
  const first = admit();
  if (first !== null) return stopped(first);
  const occurrence = selection.occurrence;
  const role = selection.role;
  const sourceWork = admit(3 + occurrence.body.length);
  if (sourceWork !== null) return stopped(sourceWork);
  const loop = input.nodeOf({ kind: "body", value: occurrence });
  if (loop?.kind !== "ForOfStatement" || loop.id !== occurrence.node || loop.origin !== selection.origin || loop.awaitModifier !== null)
    throw new TypeError("decls: an iterator call needs its actual synchronous checked occurrence");
  const selected = loop.tsonic.iteration;
  if (selected.kind !== "available") return ready({ kind: "unavailable" });
  const iteration = selected.value;
  const mechanism = iteration.mechanism;
  if (mechanism.kind !== "synchronous-iterator-protocol") return ready({ kind: "unavailable" });
  const association = admit(3);
  if (association !== null) return stopped(association);
  const iterable = iteration.iterable;
  if (iteration.subject !== loop.expression.id || mechanism.source !== iterable)
    throw new TypeError("decls: an iterator call needs its actual checked iteration operand");
  const execution = mechanism.execution;
  if (execution.kind !== "selected") return ready({ kind: "unavailable" });
  const paid = admit(3);
  if (paid !== null) return stopped(paid);
  const close = role === "close" ? execution.close : null;
  const original = role === "acquire" ? execution.acquire : role === "next" ? execution.next
    : close !== null && close.kind !== "none" ? close.call : null;
  if (original === null) return ready({ kind: "unavailable" });
  const receiver = role === "acquire" ? iterable : readSignature(deps.types, execution.acquire.signature).result;
  const carrier = readType(deps.types, receiver);
  if (carrier.kind !== "merged-interface" && carrier.kind !== "declared" && carrier.kind !== "self"
    && !(carrier.kind === "array" && role === "acquire"))
    return ready({ kind: "unavailable" });
  const choice = admit(3);
  if (choice !== null) return stopped(choice);
  const reference = original.declaration;
  const member = original.member;
  const identity = admit(1 + reference.owner.length + member.owner.length);
  if (identity !== null) return stopped(identity);
  if (reference.owner !== member.owner || reference.node !== member.node) return ready({ kind: "unavailable" });
  const marker = input.protectionOf(reference.owner);
  if (marker !== null) return ready({ kind: "protected", marker });
  const declaration = input.nodeOf({ kind: "item", value: reference });
  if ((declaration?.kind !== "MethodDeclaration" && declaration?.kind !== "MethodSignature") || declaration.id !== reference.node)
    return ready({ kind: "unavailable" });
  const selectedSignature = readSignature(deps.types, original.signature);
  const checked = declaration.tsonic;
  const endpoint = checked.signatures.length === 1 ? checked.signatures[0] : undefined;
  if (checked.definition !== reference.owner || selectedSignature.declaration !== reference.owner || selectedSignature.kind !== "call"
    || endpoint === undefined || endpoint.role === "advertised" || endpoint.declaration !== reference.owner
    || (endpoint.role === "api-body") !== (endpoint.body !== null)) return ready({ kind: "unavailable" });
  for (let position = 0; position < selectedSignature.parameters.length; position += 1) {
    const formalWork = admit();
    if (formalWork !== null) return stopped(formalWork);
    const formal = selectedSignature.parameters[position];
    if (formal === undefined || formal.kind !== "rest" && !formal.acceptsOmission)
      return ready({ kind: "unavailable" });
  }
  let bound: Result<BoundDescription>;
  if (carrier.kind === "array") {
    const source = deps.checkedArrayIteratorOf(selection, admit);
    if (source.kind === "resource-limit") return stopped(source);
    if (source.kind === "unavailable") return ready({ kind: "unavailable" });
    const paid = admit(4);
    if (paid !== null) return stopped(paid);
    const { value } = source;
    if (value.loop !== loop || value.carrier !== receiver || value.element !== carrier.element || value.readonly !== carrier.readonly
      || value.declaration !== reference.owner)
      throw new TypeError("decls: an array iterator method requires its own checked acquisition and interface application");
    bound = bindInterfaceSlots(value.description, position => position === 0 ? carrier.element : undefined, () => {
      const stop = admit();
      return stop === null ? null : stopped(stop);
    });
  } else bound = descriptionBindings(deps, receiver, carrier, unit);
  if (bound.kind === "refused") return bound;
  const inventory = bound.value.description.recipe.inventory(unit);
  if (inventory.kind === "refused") return inventory;
  const optional = close?.kind === "optional";
  let matched = false;
  const members = inventory.value.members;
  for (let index = 0; index < members.length; index += 1) {
    const memberRead = admit();
    if (memberRead !== null) return stopped(memberRead);
    const member = members[index];
    if (member === undefined) throw new TypeError("decls: a retained iterator member inventory must be dense");
    if (member.kind !== "method" || member.optional !== optional) continue;
    const origins = member.readOrigins;
    for (let index = 0; index < origins.length; index += 1) {
      const originRead = admit();
      if (originRead !== null) return stopped(originRead);
      const origin = origins[index];
      if (origin === undefined) throw new TypeError("decls: a retained iterator member must have dense origins");
      if (origin.kind !== "declared") continue;
      const compared = admit(origin.declaration.length + reference.owner.length);
      if (compared !== null) return stopped(compared);
      if (origin.declaration === reference.owner) {
        if (matched) return ready({ kind: "unavailable" });
        matched = true;
      }
    }
  }
  if (!matched) return ready({ kind: "unavailable" });
  const applicationRead = admit();
  if (applicationRead !== null) return stopped(applicationRead);
  const application = original.declaringApplication;
  let lexical = bound.value;
  if (application !== null) {
    const paid = admit();
    if (paid !== null) return stopped(paid);
    const ancestor = readType(deps.types, application);
    if (ancestor.kind !== "merged-interface" && (ancestor.kind !== "declared" || ancestor.facet !== "instance"))
      throw new TypeError("decls: an inherited iterator method needs its actual declaring interface application");
    const selected = interfaceBindings(deps, ancestor, unit);
    if (selected.kind === "refused") return selected;
    lexical = selected.value;
  }
  const next = admit(1, 3);
  if (next !== null) return stopped(next);
  return bindNominalEndpoint(input, endpoint, declaration.parent, checked.parent, receiver, lexical, "iterator method", admit,
    stopped, (request, qualifiedUnit) => ready({ kind: "qualified",
      call: { selection, original, receiver, optional, endpoint, request, unit: qualifiedUnit } }));
};

function accessorValue(deps: DeclsDeps, member: Member, role: "read" | "write", unit: UnitRequest): Result<TyId | null> {
  const origins = role === "read" ? member.readOrigins : member.writeOrigins;
  if (origins.length === 0) return ready(null);
  for (let position = 0; position < origins.length; position += 1) {
    const origin = origins[position];
    if (origin?.kind !== "declared")
      throw new TypeError("decls: an accessor value requires its actual declared origin");
    const declaration = declarationNode(deps, origin.declaration, unit);
    const stop = admitTypePublicationStep(deps.typeWork, 1 + origin.declaration.length);
    if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, declaration.origin, unit);
    if (declaration.kind !== (role === "read" ? "GetAccessor" : "SetAccessor"))
      throw new TypeError("decls: an accessor value requires the declaration of its requested arm");
  }
  const type = role === "read" ? member.read : member.write;
  if (type === null || readType(deps.types, type).kind === "error")
    throw new TypeError("decls: a declared accessor arm requires its actual checked type");
  return ready(type);
}

function accessorTypes(deps: DeclsDeps, member: Member, access: MemberTypeAccess, unit: UnitRequest): Result<MemberTypes> {
  const read = access === "write" ? ready(null) : accessorValue(deps, member, "read", unit);
  if (read.kind === "refused") return read;
  const write = access === "read" ? ready(null) : accessorValue(deps, member, "write", unit);
  if (write.kind === "refused") return write;
  return ready(selectMemberTypes(access, role => role === "read" ? read.value : write.value));
}

function constructorOf(deps: DeclsDeps, signature: Signature, authored: SigId | null, unit: UnitRequest): ConstructorCorrespondence {
  if (signature.kind !== "construct") throw new TypeError("decls: a construct inventory requires an actual construct signature");
  if (signature.declaration === null) {
    if (authored !== null) throw new TypeError("decls: an implicit constructor has no authored endpoint");
    return { signature: signature.id, declaration: null, body: null };
  }
  const original = authored === null ? null : authored === signature.id ? signature : readSignature(deps.types, authored);
  if (original?.kind !== "construct" || original.declaration !== signature.declaration)
    throw new TypeError("decls: a construct offer requires the original signature of its actual declaration");
  const node = declarationNode(deps, signature.declaration, unit);
  if (node.tsonic === null || !("signatures" in node.tsonic))
    throw new TypeError("decls: a constructor correspondence requires its actual checked endpoint");
  const endpoints = node.tsonic.signatures.filter(endpoint => endpoint.signature === original.id);
  const first = endpoints[0];
  if (first === undefined || endpoints.some(endpoint => endpoint.body !== first.body))
    throw new TypeError("decls: a constructor correspondence requires one agreeing actual body association");
  return { signature: signature.id, declaration: signature.declaration, body: first.body };
}

function describeInventory(deps: DeclsDeps, receiver: TyId, term: Pick<MemberInventory, "members" | "indexes" | "calls" | "constructs">,
  unit: UnitRequest, constructors: readonly ConstructorCorrespondence[]): MemberInventory {
  const accessors: AccessorCorrespondence[] = [];
  for (const member of term.members) {
    if (member.kind !== "accessor") continue;
    for (const origin of member.origins) {
      if (origin.kind !== "declared")
        throw new TypeError("decls: an accessor inventory requires its actual checked origin correspondence");
      const node = declarationNode(deps, origin.declaration, unit);
      if (node.kind !== "GetAccessor" && node.kind !== "SetAccessor")
        throw new TypeError("decls: an accessor origin must name its actual getter or setter declaration");
      accessors.push({ origin, getter: node.kind === "GetAccessor" ? origin.declaration : null,
        setter: node.kind === "SetAccessor" ? origin.declaration : null });
    }
  }
  return { ...term, receiver, accessors, constructors, completeness: { kind: "complete" } };
}

function nominalInventory(deps: DeclsDeps, receiver: TyId, term: NominalType, unit: UnitRequest): Result<MemberInventory> {
  const selected = descriptionBindings(deps, receiver, term, unit);
  if (selected.kind === "refused") return selected;
  const { description: { recipe }, bindings } = selected.value;
  const rows = recipe.inventory(unit);
  if (rows.kind === "refused") return rows;
  const row = rows.value;
  const keyRoots = row.indexes.map(index => index.key);
  const keys = finishTypeTransform(deps, substitute(deps.types, keyRoots, bindings, deps.typeExpansion, deps.typeWork), recipe.origin, unit);
  if (keys.kind === "refused") return keys;
  const endpoints = finishTypeTransform(deps,
    substituteSignature(deps.types, [...row.calls, ...row.constructs.map(offer => offer.signature)],
      bindings, deps.typeExpansion, "lexical", deps.typeWork), recipe.origin, unit);
  if (endpoints.kind === "refused") return endpoints;
  const indexes = row.indexes.map((index, position) => {
    const key = keys.value[position];
    if (key === undefined) throw new TypeError("decls: each actual index must retain its bound key");
    return { ...index, key };
  }).sort(compareIndexSignatures);
  const boundAt = (position: number): SigId => {
    const signature = endpoints.value[position];
    if (signature === undefined) throw new TypeError("decls: each actual interface endpoint must retain its bound signature");
    return signature;
  };
  const calls = [...new Set(row.calls.map((_, position) => boundAt(position)))].sort((first, second) => first - second);
  const constructors = row.constructs.map((offer, position) => ({ ...constructorOf(deps, readSignature(deps.types, offer.signature), offer.authored, unit),
    signature: boundAt(row.calls.length + position) })).sort((first, second) => first.signature - second.signature);
  const constructs = [...new Set(constructors.map(row => row.signature))];
  return ready(describeInventory(deps, receiver, { members: row.members, indexes, calls, constructs }, unit, constructors));
}

export const membersOf: MembersOf = (deps, receiver) => {
  const prior = typePublicationRefusalOf(deps.typeWork);
  if (prior?.kind === "refused") return settle(prior);
  const term = readType(deps.types, receiver);
  const unit: UnitRequest = { query: "membersOf", key: receiver };
  const open = (reason: MemberUnavailableReason): MemberInventory => ({ receiver, members: [], indexes: [], calls: [],
    constructs: [], accessors: [], constructors: [], completeness: { kind: "open", reasons: [reason] } });
  let inventory: MemberInventory;
  if (term.kind === "param") inventory = open({ kind: "parameter", parameter: term.parameter });
  else if (term.kind === "intrinsic" && (term.intrinsic === "any" || term.intrinsic === "unknown"))
    inventory = open({ kind: "dynamic" });
  else if (term.kind === "source-environment") inventory = { receiver, members: term.members, indexes: [], calls: [],
    constructs: [], accessors: [], constructors: [], completeness: { kind: "complete" } };
  else if (term.kind === "merged-interface" || term.kind === "declared" || term.kind === "self")
    return settle(nominalInventory(deps, receiver, term, unit));
  else if (term.kind === "shape" || term.kind === "callable") {
    const members = term.kind === "shape" ? term.members.map(member => ({ key: member.key, origins: member.origins,
      readOrigins: member.readOrigins, writeOrigins: member.writeOrigins, kind: member.kind,
      optional: member.optional, readonly: member.readonly })) : [];
    const indexes = term.kind === "shape" ? term.indexes.map(index => ({ origin: index.origin, key: index.key,
      readonly: index.readonly })) : [];
    inventory = describeInventory(deps, receiver, { members, indexes, calls: term.calls, constructs: term.constructs }, unit,
      term.constructs.map(identity => {
        const signature = readSignature(deps.types, identity);
        return constructorOf(deps, signature, signature.declaration === null ? null : identity, unit);
      }));
  } else throw new TypeError(`decls: membersOf requires the actual retained checker inventory for ${term.kind}`);
  return { kind: "done", value: { kind: "ok", value: inventory, positions: [{ position: { kind: "result" }, error: null }],
    diagnostics: [], emissions: [] } };
};

function memberAt<Value>(members: readonly Value[], ordinal: number): Value {
  if (!Number.isSafeInteger(ordinal) || ordinal < 0 || Object.is(ordinal, -0) || ordinal >= members.length)
    throw new TypeError("decls: memberTypeOf requires an actual member of the receiver inventory");
  const member = members[ordinal];
  if (member === undefined) throw new TypeError("decls: the requested member is missing from its canonical inventory");
  return member;
}

function requireProperty(member: MemberInventoryEntry): void {
  if (member.kind !== "property" || member.origins.length === 0)
    throw new TypeError("decls: memberTypeOf requires the retained type producer for this member kind");
}

export const memberTypeOf: MemberTypeOf = (deps, request) => {
  const prior = typePublicationRefusalOf(deps.typeWork);
  if (prior?.kind === "refused") return settle(prior);
  const unit: UnitRequest = { query: "memberTypeOf", key: memberTypeRequestData(request) };
  const selector = request.member;
  if (typeof selector !== "number") {
    const stop = admitTypePublicationStep(deps.typeWork);
    if (stop !== null) return settle(refuseTypeConstruction(deps.typeWork, stop, selector.origin, unit));
    const answer = deps.checkedArrayMemberOf(selector, (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
    if (answer.kind === "resource-limit") return settle(refuseTypeConstruction(deps.typeWork, answer, selector.origin, unit));
    if (answer.kind !== "complete")
      throw new TypeError("decls: a selected native member requires its actual qualified checked selection");
    const { occurrence, receiver, arms, carrier } = answer.value;
    if (occurrence.body !== selector.occurrence.body || occurrence.node !== selector.occurrence.node
      || receiver.body !== selector.receiver.body || receiver.node !== selector.receiver.node || carrier !== request.receiver
      || arms.access !== request.access || (arms.access === "write" ? arms.write : arms.read) !== selector.declaration)
      throw new TypeError("decls: a selected native member cannot borrow a crossed receiver, selection or role");
    const check = admitTypePublicationStep(deps.typeWork);
    if (check !== null) return settle(refuseTypeConstruction(deps.typeWork, check, selector.origin, unit));
    const { element, readonly } = answer.value;
    const term = readType(deps.types, carrier);
    if (term.kind !== "array" || term.readonly !== readonly || term.element !== element)
      throw new TypeError("decls: a selected native member must match its actual verified receiver application");
    const group = admitTypePublicationStep(deps.typeWork);
    if (group !== null) return settle(refuseTypeConstruction(deps.typeWork, group, selector.origin, unit));
    const description = answer.value.description;
    const selected = bindInterfaceSlots(description, position => position === 0 ? element : undefined, () => {
      const stopped = admitTypePublicationStep(deps.typeWork);
      return stopped === null ? null : refuseTypeConstruction(deps.typeWork, stopped, selector.origin, unit);
    });
    if (selected.kind === "refused") return settle(selected);
    const values = selected.value.description.recipe.member(unit, arms, request.access);
    if (values.kind === "refused") return settle(values);
    if (values.value.access !== request.access)
      throw new TypeError("decls: a selected native member must retain its exact requested access");
    return settle(bindMemberValues(deps, values.value, selected.value, unit));
  }
  const receiver = readType(deps.types, request.receiver);
  if (receiver.kind === "merged-interface" || receiver.kind === "declared" || receiver.kind === "self") {
    const selected = descriptionBindings(deps, request.receiver, receiver, unit);
    if (selected.kind === "refused") return settle(selected);
    const values = selected.value.description.recipe.member(unit, selector, request.access);
    if (values.kind === "refused") return settle(values);
    if (values.value.access !== request.access) throw new TypeError("decls: a selected nominal member must retain its exact requested access");
    return settle(bindMemberValues(deps, values.value, selected.value, unit));
  }
  if (receiver.kind !== "shape" && receiver.kind !== "source-environment")
    throw new TypeError("decls: memberTypeOf requires an actual retained typed member inventory");
  if (receiver.kind === "source-environment") {
    const member = memberAt(receiver.members, selector);
    requireProperty(member);
    return settle(ready(selectMemberTypes(request.access, role => {
      if (role === "write" && member.readonly) return null;
      const origins = role === "read" ? member.readOrigins : member.writeOrigins;
      const origin = origins.length === 1 ? origins[0] : undefined;
      let type;
      if (origin?.kind === "intrinsic") type = origin.symbol === "global-this" ? request.receiver
        : internType(deps.types, { kind: "intrinsic", intrinsic: "absence" });
      else if (origin?.kind === "declared") {
        const node = declarationNode(deps, origin.declaration, unit);
        if (node.kind === "VariableDeclaration" && node.tsonic.declaredType.kind === "available")
          type = node.tsonic.declaredType.value ?? undefined;
      }
      if (type === undefined || readType(deps.types, type).kind === "error")
        throw new TypeError("decls: a global member requires its exact checked selected value");
      return type;
    })));
  }
  const member = memberAt(receiver.members, selector);
  if (member.kind === "accessor") return settle(accessorTypes(deps, member, request.access, unit));
  requireProperty(member);
  for (const origin of member.origins) {
    if (origin.kind !== "declared")
      throw new TypeError("decls: memberTypeOf requires the retained type producer for this member origin");
    const node = declarationNode(deps, origin.declaration, unit);
    if (node.kind !== "PropertySignature" || node.type === null)
      throw new TypeError("decls: memberTypeOf requires the actual type of this property's declaration or inferred part");
  }
  if (!("read" in member)) throw new TypeError("decls: a structural field requires its checked read and write types");
  return settle(ready(selectMemberTypes(request.access, role => {
    const type = role === "read" ? member.read : member.write;
    if (role === "read" && type === null) throw new TypeError("decls: a declared structural field requires its actual read type");
    if (type !== null && readType(deps.types, type).kind === "error")
      throw new TypeError("decls: memberTypeOf cannot publish an error type without its actual cause");
    return type;
  })));
};
