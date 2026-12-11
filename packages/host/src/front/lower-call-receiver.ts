import type { DefId, LocalRef, NodeId, RawSignatureId, TyId } from "../ids/contract.js";
import { decodeDefId } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import { checkedClassQualifierOf, resolveAdmittedModuleBinding, unparenthesizedExpression } from "../ir-hir/index.js";
import type { BindingScope, TypeBinding, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep, readType } from "../ir-types/index.js";
import { directChildOf, sameSource, sourceOccurrence } from "./bindings.js";
import type { RawCallCandidate, RawCallReceiverBindings, RawLexicalCallee, RawNodeRef } from "./contract.js";
import { convertRawType } from "./type-conversion.js";
import type { ConversionResult, TypeConversion } from "./type-conversion.js";

function fail(message: string): never {
  throw new TypeError("front: " + message);
}

export interface CheckedCallSource extends Hir.HirBindingViews {
  readonly callee: Hir.Expression<Hir.CheckedPhase>;
  readonly readOperand: (node: NodeId) => ConversionResult<Hir.CapturedFact<TyId>>;
  readonly scopeOf: (node: NodeId) => BindingScope | null;
  readonly localOf: (node: NodeId) => LocalRef | null;
}

type Call = Extract<RawCallCandidate["application"], { readonly kind: "call" }>;
type CandidateBindings = ConversionResult<Hir.HirCandidate["bindings"]>;

export function namespaceCallQualifier(conversion: TypeConversion, application: Call, original: RawNodeRef,
  definition: DefId, checked: CheckedCallSource): ConversionResult<boolean> {
  const no = { kind: "complete", value: false } satisfies ConversionResult<boolean>;
  const callee = checked.callee;
  if (callee.kind !== "PropertyAccessExpression" || callee.questionDotToken !== null) return no;
  const receiver = callee.expression;
  if (receiver.kind !== "Identifier" || receiver.tsonic.role !== "value" || receiver.tsonic.resolution.kind !== "binding") return no;
  const { deps, raw, typeWork } = conversion;
  if (!sameSource(application.receiver, { module: raw.module, node: receiver.id })) return no;
  const admit = (work: number, records = 0) => admitTypePublicationStep(typeWork, work, records);
  const binding = resolveAdmittedModuleBinding(checked, receiver.tsonic.resolution.occurrence, "value", admit);
  if (binding.kind === "resource-stop") return binding.stop;
  const target = binding.value.target;
  if (target.kind !== "available" || target.value.kind !== "module") return no;
  const header = admit(4 + target.value.module.length);
  if (header !== null) return header;
  if (sourceOccurrence(deps, original)?.kind !== "FunctionDeclaration" || callee.tsonic.role !== "value"
    || callee.tsonic.origins.kind !== "available" || callee.name.kind !== "Identifier") return no;
  const exports = deps.exportsOf(target.value.module);
  if (exports?.module !== target.value.module) return no;
  const name = callee.name.text;
  let start = 0;
  let end = exports.entries.length;
  while (start < end) {
    const read = admit(1);
    if (read !== null) return read;
    const position = start + Math.floor((end - start) / 2);
    const entry = exports.entries[position];
    if (entry === undefined) return fail("a module export inventory must be dense");
    const key = entry.name;
    const compare = admit(name.length + key.length);
    if (compare !== null) return compare;
    if (key < name) { start = position + 1; continue; }
    if (name < key) { end = position; continue; }
    if (entry.typeOnlyStar !== null) return no;
    let exported: Hir.HirBindingSemanticTarget | null;
    if (entry.target.kind === "declarations") exported = entry.target;
    else {
      const resolved = resolveAdmittedModuleBinding(checked, entry.target.occurrence, "value", admit);
      if (resolved.kind === "resource-stop") return resolved.stop;
      exported = resolved.value.target.kind === "available" ? resolved.value.target.value : null;
    }
    if (exported?.kind !== "declarations") return no;
    for (let index = 0; index < exported.definitions.length; index += 1) {
      const row = admit(1);
      if (row !== null) return row;
      const candidate = exported.definitions[index];
      if (candidate === undefined) return fail("a module export declaration group must be dense");
      const paid = admit(candidate.length + definition.length);
      if (paid !== null) return paid;
      if (candidate !== definition) continue;
      const origins = callee.tsonic.origins.value;
      for (let at = 0; at < origins.length; at += 1) {
        const row = admit(1);
        if (row !== null) return row;
        const origin = origins[at];
        if (origin === undefined) return fail("a selected property origin group must be dense");
        if (origin.kind !== "declared") continue;
        const identity = admit(origin.declaration.length + definition.length);
        if (identity !== null) return identity;
        if (origin.declaration === definition) return { kind: "complete", value: true };
      }
      return no;
    }
    return no;
  }
  return no;
}

function unavailable(reason?: Extract<CandidateBindings, { readonly kind: "complete" }>["value"] &
  { readonly kind: "unavailable" }): CandidateBindings {
  return { kind: "complete", value: reason ?? { kind: "unavailable", reason: "missing-original-component", causes: [] } };
}

export function projectLexicalCallBindings(conversion: TypeConversion, application: Call, original: RawNodeRef,
  lexical: RawLexicalCallee, methodBindings: readonly TypeBinding[], checked: CheckedCallSource): CandidateBindings {
  const { deps, raw, typeWork } = conversion;
  const header = admitTypePublicationStep(typeWork, 9);
  if (header !== null) return header;
  const callee = unparenthesizedExpression<Hir.CheckedPhase>(checked.callee);
  const occurrence = sourceOccurrence(deps, original);
  const formal = lexical.formal;
  if (!sameSource(lexical.declaration, original) || original.module !== raw.module || formal.module !== original.module ||
    occurrence?.kind !== "FunctionType" || occurrence.parent !== formal.node ||
    application.receiver !== null || application.receiverBindings.kind !== "unqualified" ||
    callee.kind !== "Identifier" || callee.tsonic.role !== "value" || callee.tsonic.resolution.kind !== "local" ||
    !sameSource(application.callee, { module: raw.module, node: callee.id }))
    return fail("a lexical call must retain its own checked formal and callable type");
  const local = checked.localOf(formal.node);
  const actual = callee.tsonic.resolution.local;
  if (local === null) return fail("a lexical call must retain its own checked formal and callable type");
  const identity = admitTypePublicationStep(typeWork, local.body.length + actual.body.length);
  if (identity !== null) return identity;
  if (local.body !== actual.body || local.local !== actual.local)
    return fail("a lexical call must retain its own checked formal and callable type");
  const declaration = checked.scopeOf(original.node);
  const caller = checked.scopeOf(application.invocation.node);
  if (declaration === null || caller === null || declaration.classParameters.length !== 0 || declaration.selfOwners.length !== 0 ||
    declaration.methodParameters.length !== methodBindings.length)
    return fail("a lexical call needs its actual original callable and caller scopes");
  const room = admitTypePublicationStep(typeWork, 2, 6);
  if (room !== null) return room;
  const available = new Set<DefId>();
  for (const family of [caller.classParameters, caller.capturedParameters, caller.methodParameters]) {
    for (let position = 0; position < family.length; ++position) {
      const row = admitTypePublicationStep(typeWork);
      if (row !== null) return row;
      const parameter = family[position];
      if (parameter === undefined) return fail("a caller's lexical scope is dense");
      const retained = admitTypePublicationStep(typeWork, parameter.length, 1);
      if (retained !== null) return retained;
      available.add(parameter);
    }
  }
  const capturedBindings: TypeBinding[] = [];
  for (let position = 0; position < declaration.capturedParameters.length; ++position) {
    const row = admitTypePublicationStep(typeWork);
    if (row !== null) return row;
    const parameter = declaration.capturedParameters[position];
    if (parameter === undefined) return fail("a callable's captured lexical scope is dense");
    const retained = admitTypePublicationStep(typeWork, parameter.length, 1);
    if (retained !== null) return retained;
    if (!available.has(parameter)) return unavailable();
    capturedBindings.push({ kind: "rigid", parameter });
  }
  return { kind: "complete", value: { kind: "available", value: {
    classBindings: [], methodBindings, capturedBindings, selfBindings: [],
  } } };
}

function verifyMemberOrigin(conversion: TypeConversion,
  callee: Hir.PropertyAccessExpression<Hir.CheckedPhase> | Hir.ElementAccessExpression<Hir.CheckedPhase>,
  original: RawNodeRef): ReturnType<typeof admitTypePublicationStep> {
  const { deps, typeWork } = conversion;
  if (callee.tsonic.role !== "value") return fail("a selected receiver must be the actual authored callee operand");
  const member = deps.definitionOf(original);
  const origins = callee.tsonic.origins;
  let found = false;
  if (origins.kind === "available") for (let index = 0; index < origins.value.length; index += 1) {
    const read = admitTypePublicationStep(typeWork);
    if (read !== null) return read;
    const origin = origins.value[index];
    if (origin?.kind !== "declared") continue;
    const identity = admitTypePublicationStep(typeWork, member.length + origin.declaration.length);
    if (identity !== null) return identity;
    if (origin.declaration === member) { found = true; break; }
  }
  if (!found) return fail("a selected receiver call must retain the actual checked member");
  return null;
}

export function callableFieldOf(conversion: TypeConversion, application: Call, original: RawNodeRef):
  RawNodeRef | TypePublicationStop | null {
  const qualifier = application.receiverBindings;
  if (qualifier.kind !== "class" || application.receiver === null) return null;
  const { deps, typeWork } = conversion;
  const head = admitTypePublicationStep(typeWork);
  if (head !== null) return head;
  const signature = sourceOccurrence(deps, original);
  if (signature?.kind !== "FunctionType" || signature.parent === null) return null;
  const slot = admitTypePublicationStep(typeWork, 3, 1);
  if (slot !== null) return slot;
  const member = { module: original.module, node: signature.parent };
  const storage = sourceOccurrence(deps, member);
  if (storage?.parent == null || qualifier.owner.module !== member.module) return null;
  if (storage.kind === "PropertyDeclaration")
    return storage.parent === qualifier.owner.node && storage.typeSyntax?.kind === "property-annotation"
      && storage.typeSyntax.type === signature.node ? member : null;
  if (storage.kind !== "Parameter" || storage.parameterAnnotation !== signature.node) return null;
  const header = admitTypePublicationStep(typeWork, 2, 1);
  if (header !== null) return header;
  const constructor = sourceOccurrence(deps, { module: member.module, node: storage.parent });
  return constructor?.kind === "Constructor" && constructor.parent === qualifier.owner.node ? member : null;
}

export function projectReceiverBindings(conversion: TypeConversion, application: Call, original: RawNodeRef,
  offer: RawSignatureId, argumentBindings: readonly TypeBinding[], checked: CheckedCallSource,
  callableField: RawNodeRef | null): CandidateBindings {
  const { raw, typeWork } = conversion;
  const first = admitTypePublicationStep(typeWork, 5);
  if (first !== null) return first;
  const receiver = application.receiver;
  const qualifier = application.receiverBindings;
  const callee = unparenthesizedExpression<Hir.CheckedPhase>(checked.callee);
  const access = callee.kind === "PropertyAccessExpression" || callee.kind === "ElementAccessExpression" ? callee : null;
  if (receiver !== null && (access === null || !sameSource(receiver, { module: raw.module, node: access.expression.id })))
    return fail("a selected receiver must be the actual authored callee operand");
  if (qualifier.kind === "unavailable-interface") return unavailable();
  if (qualifier.kind === "interface")
    return projectInterfaceBindings(conversion, application, qualifier, original, offer, argumentBindings, checked, access);
  if (receiver === null || access === null) return fail("a selected receiver must be the actual authored callee operand");
  const selected = verifyMemberOrigin(conversion, access, callableField ?? original);
  if (selected !== null) return selected;
  const family = access.tsonic.role === "value" ? access.tsonic.staticFamilyQualifier : null;
  if (qualifier.kind === "unqualified" && family === null) return unavailable();
  const checkedType = checked.readOperand(receiver.node);
  if (checkedType.kind !== "complete") return checkedType;
  if (checkedType.value.kind !== "available") return unavailable();
  if (qualifier.kind === "unqualified") {
    if (family === null) return fail("a static family call requires its actual qualifier");
    const opened = admitTypePublicationStep(typeWork, 4);
    if (opened !== null) return opened;
    const declaration = sourceOccurrence(conversion.deps, original);
    if (declaration?.kind !== "MethodDeclaration" || declaration.parent === null
      || conversion.deps.definitionOf({ module: original.module, node: declaration.parent }) !== family.variant)
      return fail("a static family call must name its actual declaring variant");
    let stop: TypePublicationStop | null = null;
    const selected = checkedClassQualifierOf(access.expression, receiver.node, checkedType.value.value, family.variant, family, {
      bindingOf: checked.bindingOf, typeOf: type => readType(conversion.deps.types, type),
      admit: (work, records) => (stop ??= admitTypePublicationStep(typeWork, work, records)) === null,
    });
    return stop ?? (selected === null ? unavailable() : staticCallBindings(typeWork, argumentBindings));
  }
  return projectClassBindings(conversion, application, qualifier, original, offer, argumentBindings, checkedType.value.value, callableField);
}

function projectInterfaceBindings(conversion: TypeConversion, application: Call,
  qualifier: Extract<RawCallReceiverBindings, { readonly kind: "interface" }>, original: RawNodeRef,
  offer: RawSignatureId, methodBindings: readonly TypeBinding[], checked: CheckedCallSource,
  access: Hir.PropertyAccessExpression<Hir.CheckedPhase> | Hir.ElementAccessExpression<Hir.CheckedPhase> | null): CandidateBindings {
  const { deps, raw, typeWork } = conversion;
  const ready = admitTypePublicationStep(typeWork, 8);
  if (ready !== null) return ready;
  const { fragment, group } = qualifier;
  const declaration = sourceOccurrence(deps, original);
  const originalSignature = raw.types.signatures[offer];
  if (declaration?.kind !== "MethodSignature" && declaration?.kind !== "CallSignature" ||
    original.module !== fragment.module || declaration.parent !== fragment.node ||
    raw.types.interfaceGroups[group.ordinal] !== group || originalSignature?.id !== offer ||
    !sameSource(originalSignature.declaration, original))
    return fail("an interface call must retain its actual signature, fragment and interface group");
  const receiver = application.receiver;
  if (declaration.kind === "MethodSignature" && receiver !== null) {
    if (access === null) return fail("an interface method must retain its actual checked access");
    const selected = verifyMemberOrigin(conversion, access, original);
    if (selected !== null) return selected;
  }
  const { declarations, slots } = group.evidence;
  let owned = false;
  for (let index = 0; index < declarations.length; ++index) {
    const paid = admitTypePublicationStep(typeWork);
    if (paid !== null) return paid;
    if (sameSource(declarations[index], fragment)) { owned = true; break; }
  }
  if (!owned || slots.length !== qualifier.arguments.length)
    return fail("an interface call must cover the slots of its actual declaring group");
  const owner = deps.definitionOf(fragment);
  const identity = admitTypePublicationStep(typeWork, owner.length);
  if (identity !== null) return identity;
  const path = decodeDefId(owner);
  if (path.kind !== "decoded" || path.value.segments.length !== 1) return unavailable();
  const self = qualifier.self;
  const explicit = originalSignature.receiver;
  if (explicit.kind !== "available" || (self === null) !== (explicit.value !== null))
    return fail("an interface call must retain the selected declaration's actual lexical Self");
  const setup = admitTypePublicationStep(typeWork, 1, self === null ? 5 : 6);
  if (setup !== null) return setup;
  const classBindings: TypeBinding[] = [];
  for (let index = 0; index < slots.length; ++index) {
    const paid = admitTypePublicationStep(typeWork, 8, 1);
    if (paid !== null) return paid;
    const slot = slots[index];
    const row = qualifier.arguments[index];
    if (slot?.scope !== "local" || row === undefined)
      return fail("an interface call must retain every actual original lexical binding");
    const { parameter: binder, declaration, argument, scope, explicitTypeNode, defaultTypeNode } = row;
    if (scope !== "local" || explicitTypeNode !== null || defaultTypeNode !== null ||
      argument.kind !== "available" || !sameSource(declaration, binder))
      return fail("an interface call must retain every actual original lexical binding");
    const parameter = deps.definitionOf(binder);
    const identity = admitTypePublicationStep(typeWork, parameter.length + owner.length);
    if (identity !== null) return identity;
    if (binder.module !== fragment.module || !directChildOf(parameter, owner))
      return fail("an interface call binding must name a parameter of the selected fragment");
    let bound = false;
    for (let position = 0; position < slot.parameters.length; ++position) {
      const member = admitTypePublicationStep(typeWork);
      if (member !== null) return member;
      if (sameSource(slot.parameters[position], binder)) { bound = true; break; }
    }
    const type = raw.types.types[argument.value];
    const component = type === undefined ? undefined : raw.types.components[type.component];
    const selected = component?.path?.step;
    if (!bound || type?.id !== argument.value || component?.path?.prefix !== null ||
      !sameSource(component.root, application.invocation) || selected?.kind !== "type-argument" ||
      selected.index !== index || !sameSource(selected.declaration, binder))
      return fail("an interface call binding must retain the actual invocation and selected slot");
    const value = convertRawType(conversion, type.id);
    if (value.kind === "unavailable") return unavailable(value);
    if (value.kind !== "complete") return value;
    classBindings.push({ kind: "bound", parameter, type: value.value.type });
  }
  let selfType: TyId | null = null;
  if (self !== null) {
    const paid = admitTypePublicationStep(typeWork, self.kind === "mapped" ? 4 : 1);
    if (paid !== null) return paid;
    if (self.kind === "mapped") {
      const type = raw.types.types[self.type];
      const component = type === undefined ? undefined : raw.types.components[type.component];
      if (type?.id !== self.type || !sameSource(component?.root, application.invocation) ||
        component?.path?.prefix !== null || component.path.step.kind !== "receiver" || component.path.step.signature !== offer)
        return fail("an interface call must retain the actual qualified lexical Self");
      const value = convertRawType(conversion, type.id);
      if (value.kind === "unavailable") return unavailable(value);
      if (value.kind !== "complete") return value;
      selfType = value.value.type;
    } else {
      const operand = declaration.kind === "CallSignature" ? application.callee : receiver;
      if (operand === null) return fail("an interface call must retain the actual checked Self operand");
      const value = checked.readOperand(operand.node);
      if (value.kind !== "complete") return value;
      if (value.value.kind !== "available") return unavailable();
      selfType = value.value.value;
    }
  }
  return { kind: "complete", value: { kind: "available", value: {
    classBindings, methodBindings, capturedBindings: [], selfBindings: selfType === null ? [] : [{ kind: "bound", owner, type: selfType }],
  } } };
}

function staticCallBindings(work: TypePublicationWork, methodBindings: readonly TypeBinding[]): CandidateBindings {
  const reserve = admitTypePublicationStep(work, 0, 5);
  if (reserve !== null) return reserve;
  return { kind: "complete", value: { kind: "available", value: { classBindings: [], methodBindings, capturedBindings: [], selfBindings: [] } } };
}

function projectClassBindings(conversion: TypeConversion, application: Call,
  qualifier: Extract<RawCallReceiverBindings, { readonly kind: "class" }>, original: RawNodeRef,
  offer: RawSignatureId, argumentBindings: readonly TypeBinding[], receiverType: TyId, callableField: RawNodeRef | null): CandidateBindings {
  const { deps, raw, typeWork } = conversion;
  const receiverTerm = readType(deps.types, receiverType);
  const classOwner = qualifier.owner;
  const readClass = admitTypePublicationStep(typeWork, 4);
  if (readClass !== null) return readClass;
  const classSource = sourceOccurrence(deps, classOwner);
  const owner = deps.definitionOf(classOwner);
  const member = deps.definitionOf(original);
  let type = receiverType;
  const declaringApplication = qualifier.application;
  if (declaringApplication !== null) {
    const source = admitTypePublicationStep(typeWork, 5);
    if (source !== null) return source;
    if (receiverTerm.kind === "declared" ? receiverTerm.facet !== "instance" || receiverTerm.definition === owner
      : receiverTerm.kind !== "self" || receiverTerm.owner === owner)
      return fail("an inherited application needs its actual distinct class receiver");
    const rawType = raw.types.types[declaringApplication];
    const component = rawType === undefined ? undefined : raw.types.components[rawType.component];
    if (rawType?.id !== declaringApplication || !sameSource(component?.root, application.invocation)
      || component?.path?.prefix !== null || component.path.step.kind !== "receiver"
      || component.path.step.signature !== offer)
      return fail("an inherited application must retain its actual qualified selected receiver component");
    const converted = convertRawType(conversion, rawType.id);
    if (converted.kind === "unavailable") return fail("an inherited application needs its actual checked declaring instance");
    if (converted.kind !== "complete") return converted;
    type = converted.value.type;
  }
  const term = type === receiverType ? receiverTerm : readType(deps.types, type);
  if ((classSource?.kind !== "ClassDeclaration" && classSource?.kind !== "ClassExpression")
    || term.kind !== "declared" && term.kind !== "self"
    || (term.kind === "declared" ? term.definition !== owner : term.owner !== owner))
    return fail("a selected class application must retain the actual checked declaring class");
  if (declaringApplication !== null && (term.kind !== "declared" || term.facet !== "instance"))
    return fail("an inherited class application must be the actual applied instance");
  const staticReceiver = term.kind === "declared" && term.facet === "value";
  const arguments_ = qualifier.arguments;
  if (term.kind === "declared" && arguments_.length !== term.arguments.length || staticReceiver && arguments_.length !== 0)
    return fail("a selected class application must retain its actual checked receiver argument inventory");
  const scope = admitTypePublicationStep(typeWork, 3 + owner.length + member.length);
  if (scope !== null) return scope;
  const declaration = sourceOccurrence(deps, original);
  const classPath = decodeDefId(owner);
  const fullScope = classPath.kind === "decoded" && classPath.value.segments.length === 1 && (callableField !== null
    || declaration?.kind === "MethodDeclaration" && original.module === classOwner.module && declaration.parent === classOwner.node);
  if (staticReceiver) return fullScope ? staticCallBindings(typeWork, argumentBindings) : unavailable();
  const reserve = fullScope ? admitTypePublicationStep(typeWork, 0, 6) : null;
  if (reserve !== null) return reserve;
  const classBindings: TypeBinding[] | null = fullScope ? [] : null;
  for (let index = 0; index < arguments_.length; index += 1) {
    const read = admitTypePublicationStep(typeWork, 6, classBindings === null ? 0 : 1);
    if (read !== null) return read;
    const argument = arguments_[index];
    if (argument === undefined || argument.scope !== "local" || argument.argument.kind !== "available"
      || argument.explicitTypeNode !== null || !sameSource(argument.declaration, argument.parameter))
      return fail("a receiver class argument must retain its actual original binder");
    const binder = argument.parameter;
    const parameter = deps.definitionOf(binder);
    const paid = admitTypePublicationStep(typeWork, parameter.length + owner.length);
    if (paid !== null) return paid;
    if (binder.module !== classOwner.module || !directChildOf(parameter, owner))
      return fail("a receiver class argument must name a parameter of the actual class");
    const rawType = raw.types.types[argument.argument.value];
    const component = rawType === undefined ? undefined : raw.types.components[rawType.component];
    const slot = component?.path?.step;
    if (rawType?.id !== argument.argument.value || !sameSource(component?.root, application.invocation)
      || component?.path?.prefix !== null || slot?.kind !== "type-argument" || slot.index !== index || !sameSource(slot.declaration, binder))
      return fail("a receiver class argument must retain its actual invocation and slot");
    const image = convertRawType(conversion, rawType.id);
    if (image.kind === "unavailable") return fail("a receiver class argument requires its actual checked value");
    if (image.kind !== "complete") return image;
    const selected = image.value.type;
    const actual = readType(deps.types, selected);
    if (term.kind === "self" ? actual.kind !== "param" || actual.parameter !== parameter
      : term.arguments[index] !== selected)
      return fail("a receiver class argument must agree with its actual checked receiver type");
    classBindings?.push({ kind: "bound", parameter, type: selected });
  }
  if (classBindings === null) return unavailable();
  if (callableField !== null) return { kind: "complete", value: { kind: "available", value: {
    classBindings: [], methodBindings: argumentBindings, capturedBindings: classBindings, selfBindings: [],
  } } };
  return { kind: "complete", value: { kind: "available", value: { classBindings,
    methodBindings: argumentBindings, capturedBindings: [], selfBindings: [{ kind: "bound", owner, type }] } } };
}
