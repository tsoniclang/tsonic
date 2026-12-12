import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { UnitRequest } from "../diag/contract.js";
import type { DefId, ItemNodeRef, TyId } from "../ids/contract.js";
import { admitBindingIdentity } from "../ir-facts/index.js";
import type { CheckedPhase, ClassDeclaration, ClassExpression, HirCallableEndpoint } from "../ir-hir/contract.js";
import { checkedInterfaceHeritageSourcesOf } from "../ir-hir/index.js";
import type { ClassHeritage, ClassHeritageRequest } from "../ir-infer/contract.js";
import type { TirBody, TirClassConstruction } from "../ir-tir/contract.js";
import type { BindingScope, BindingVector, BodyInstance, ClassDispatchRole, MemberInventoryEntry, ReachedClass, Signature, TypeBinding } from "../ir-types/contract.js";
import { prepareClassBindings, projectBindingScope, readSignature, readType, visitDeclaredInstances } from "../ir-types/index.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import type { SourceBarrier } from "./source-barrier.js";

type Admit = (work?: number, records?: number) => DataflowStop | null;
interface Implementation {
  readonly owner: DefId;
  readonly endpoint: HirCallableEndpoint;
  readonly ordinal: number;
}

export function memberImplementation(sources: CheckedSourceViews, member: MemberInventoryEntry, role: ClassDispatchRole, admit: Admit,
  invalid: (message: string) => never): DataflowResult<Implementation | null> {
  const missing: DataflowResult<null> = { kind: "complete", value: null };
  const origins = role === "setter" ? member.writeOrigins : member.readOrigins;
  const declarationKind = role === "method" ? "MethodDeclaration" : role === "getter" ? "GetAccessor" : "SetAccessor";
  let implementation: Implementation | null = null;
  for (let index = 0; index < origins.length; index += 1) {
    const read = admit();
    if (read !== null) return read;
    const origin = origins[index];
    if (origin?.kind !== "declared") return missing;
    const name = admit(origin.declaration.length);
    if (name !== null) return name;
    const reference = sources.declarationSourceOf(origin.declaration);
    const method = reference === null ? null : sources.nodeOf(reference);
    if (method?.kind !== declarationKind || method.tsonic.definition !== origin.declaration) return missing;
    const owner = method.tsonic.parent;
    if (owner === null || method.body === null) continue;
    const methodScope = admit(1 + owner.length);
    if (methodScope !== null) return methodScope;
    const parent = sources.declarationSourceOf(owner);
    const klass = parent === null ? null : sources.nodeOf(parent);
    if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression" || klass.id !== method.parent
      || klass.origin.module !== method.origin.module || klass.tsonic.definition !== owner) return missing;
    let ordinal = 0;
    for (let position = 0; position < method.tsonic.signatures.length; position += 1) {
      const read = admit();
      if (read !== null) return read;
      const endpoint = method.tsonic.signatures[position];
      if (endpoint === undefined) return invalid("A reached method endpoint inventory must be dense.");
      if (endpoint.role !== "api-body") continue;
      const body = endpoint.body;
      if (body === null) { ++ordinal; continue; }
      const qualified = admit(1 + body.length + endpoint.declaration.length);
      if (qualified !== null) return qualified;
      const actual = sources.bodies.get(body);
      if (endpoint.declaration !== origin.declaration || actual?.owner !== endpoint.declaration || actual.root !== method.body
        || implementation !== null) return missing;
      const retained = admit(0, 1);
      if (retained !== null) return retained;
      implementation = { owner, endpoint, ordinal };
      ++ordinal;
    }
  }
  return { kind: "complete", value: implementation };
}

export function methodBindings(classBindings: BindingVector, sourceMethods: readonly TypeBinding[], scope: BindingScope,
  admit: Admit): DataflowResult<BindingVector | null> {
  const missing: DataflowResult<null> = { kind: "complete", value: null };
  if (scope.methodParameters.length !== sourceMethods.length) return missing;
  let complete: BindingVector = classBindings;
  if (sourceMethods.length !== 0) {
    const room = admit(1, 2);
    if (room !== null) return room;
    const methods: TypeBinding[] = [];
    for (let index = 0; index < sourceMethods.length; index += 1) {
      const row = admit(2, 1);
      if (row !== null) return row;
      const source = sourceMethods[index];
      const parameter = scope.methodParameters[index];
      if (source?.kind !== "bound" || parameter === undefined) return missing;
      const identity = admit(parameter.length);
      if (identity !== null) return identity;
      methods.push({ kind: "bound", parameter, type: source.type });
    }
    complete = { classBindings: classBindings.classBindings, methodBindings: methods, capturedBindings: classBindings.capturedBindings,
      selfBindings: classBindings.selfBindings };
  }
  const exact = projectBindingScope(complete, scope, admit);
  if (exact.kind !== "complete") return exact.stop;
  return exact;
}

export type AuthoredMemberSlot = { readonly kind: "new" }
  | { readonly kind: "override"; readonly definition: DefId; readonly body: BodyInstance };

export function inheritedDeclaration(source: SourceBarrier, sources: CheckedSourceViews, unit: UnitRequest, owner: DefId,
  baseOwner: DefId, member: DefId, role: ClassDispatchRole, admit: Admit, invalid: (message: string) => never):
  DataflowResult<Implementation | "new" | null> {
  const missing: DataflowResult<null> = { kind: "complete", value: null };
  const query = admit(2 + baseOwner.length, 1);
  if (query !== null) return query;
  const own = source.classDescriptionOf(owner, "instance");
  const base = source.classDescriptionOf(baseOwner, "instance");
  if (own === null || base === null) return missing;
  const family = role === "method" ? "method" : "accessor";
  const header = own.recipe.header(unit, role === "setter" ? { access: "write", write: member } : { access: "read", read: member });
  if (header.kind === "refused") return header;
  if (header.value?.kind !== family) return missing;
  const previous = base.recipe.header(unit, header.value.key);
  if (previous.kind === "refused") return previous;
  if (previous.value === null) return { kind: "complete", value: "new" };
  return previous.value.kind === family && !previous.value.optional
    ? memberImplementation(sources, previous.value, role, admit, invalid) : missing;
}

export type DeclarationClass = ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>;

export function authoredInstanceClass(source: SourceBarrier, sources: CheckedSourceViews, definition: DefId,
  invalid: (message: string) => never): DeclarationClass | null {
  if (source.nativeNominals?.has(definition) || source.classDescriptionOf(definition, "instance") === null) return null;
  const reference = sources.declarationSourceOf(definition);
  const node = reference === null ? null : sources.nodeOf(reference);
  if (node?.kind !== "ClassDeclaration" && node?.kind !== "ClassExpression")
    return invalid("An exposed class recipe belongs to its original declaration.");
  return node;
}

export function classDeclarationEntries(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount, unit: UnitRequest,
  heritageOf: (request: ClassHeritageRequest) => DataflowResult<ClassHeritage>,
  offer: (instance: BodyInstance, signature: Signature, receiver: ReachedClass | null) => DataflowStop | null,
  invalid: (message: string) => never) {
  const admit: Admit = (work = 1, records = 0) => chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records));
  const scopeOf = (definition: DefId) => source.descriptions.get(definition)?.generics
    ?? invalid("An implemented interface member requires its actual source declaration scope.");
  let exposedClasses: Set<DeclarationClass> | null = null;
  let internalClasses: Set<DeclarationClass> | null = null;
  const requireDeclaration = (node: DeclarationClass, required: boolean, exposed: boolean): DataflowStop | boolean => {
    if (!required && source.classesWithOpenCode === null) return false;
    const read = admit(2);
    if (read !== null) return read;
    if (!required && source.classesWithOpenCode !== null) {
      const key = node.tsonic.definition;
      const lookup = admit(key.length);
      if (lookup !== null) return lookup;
      if (!source.classesWithOpenCode.has(key)) return false;
    }
    if (exposedClasses?.has(node) || !exposed && internalClasses?.has(node)) return true;
    const classes = exposed ? exposedClasses : internalClasses;
    const grow = admit(1, classes === null ? 2 : 1);
    if (grow !== null) return grow;
    if (exposed) (exposedClasses ??= new Set()).add(node);
    else (internalClasses ??= new Set()).add(node);
    return true;
  };
  const rootDeclaration = (node: DeclarationClass, exposed: boolean): DataflowStop | null => {
    const retained = requireDeclaration(node, exposed, exposed);
    return typeof retained === "boolean" ? null : retained;
  };
  const include = (node: ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>, type: TyId, exposed: boolean, lexical: () => BindingVector): DataflowStop | null => {
    const storage = admit(3, 3);
    if (storage !== null) return storage;
    const bindingsOf = prepareClassBindings(lexical(), scopeOf, admit, invalid);
    const lineage = new Map<DefId, ReachedClass>();
    let current = type;
    for (;;) {
      const header = admit();
      if (header !== null) return header;
      const term = readType(source.types, current);
      if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null)
        return invalid("A required class declaration has concrete instance carriers.");
      const paid = admit(2 + term.definition.length, 2);
      if (paid !== null) return paid;
      if (lineage.has(term.definition)) return invalid("A class hierarchy cannot repeat a declaring class.");
      const bindings = bindingsOf(current, term.definition, term.arguments);
      if ("kind" in bindings) return bindings;
      lineage.set(term.definition, { type: current, bindings });
      const base = heritageOf({ declaration: term.definition, instance: current, bindings });
      if (base.kind !== "complete") return base;
      if (base.value.kind !== "base") break;
      current = base.value.base;
    }
    const reached = lineage.get(node.tsonic.definition);
    if (reached === undefined || reached.type !== type)
      return invalid("The required class must own its instantiated declaration and member inventory.");
    let required = exposed;
    for (const definition of lineage.keys()) {
      const read = admit(2 + definition.length);
      if (read !== null) return read;
      const at = sources.declarationSourceOf(definition);
      const klass = at === null ? null : sources.nodeOf(at);
      if (klass?.kind !== "ClassDeclaration" && klass?.kind !== "ClassExpression")
        return invalid("The implemented interface clause belongs to its original declaring class.");
      const retained = requireDeclaration(klass, required, exposed);
      if (typeof retained !== "boolean") return retained;
      required = retained;
      const scan = checkedInterfaceHeritageSourcesOf<DataflowStop>(klass, { admit, invalid: () => invalid("Invalid checked interface clause."),
        visit(_clause, operand) {
          const field = admit(2);
          if (field !== null) return field;
          const phase = operand.tsonic;
          if (phase.role !== "heritage" || phase.type.kind !== "available") return null;
          const term = readType(source.types, phase.type.value);
          const declaration = term.kind === "declared" ? term.definition : term.kind === "merged-interface" ? term.definitions[0] : undefined;
          if (declaration === undefined) return null;
          const key = admit(1 + declaration.length);
          if (key !== null) return key;
          const inventory = source.interfaceDescriptionOf(declaration)?.recipe.inventory(unit);
          if (inventory === undefined) return null;
          if (inventory.kind === "refused") return inventory;
          for (let index = 0; index < inventory.value.members.length; index += 1) {
            const read = admit();
            if (read !== null) return read;
            const slot = inventory.value.members[index];
            if (slot === undefined) return invalid("An implemented interface has dense member headers.");
            const paid = admit(1 + node.tsonic.definition.length);
            if (paid !== null) return paid;
            const concrete = source.classDescriptionOf(node.tsonic.definition, "instance");
            if (concrete === null) return invalid("An implemented member requires its class declaration recipe.");
            const actual = concrete.recipe.header(unit, slot.key);
            if (actual.kind === "refused") return actual;
            const member = actual.value;
            if (member === null) continue;
            const retain = (header: MemberInventoryEntry, role: ClassDispatchRole): DataflowStop | null => {
              const selected = memberImplementation(sources, header, role, admit, invalid);
              if (selected.kind !== "complete") return selected;
              if (selected.value === null || selected.value.endpoint.body === null) return null;
              const { owner, endpoint } = selected.value;
              const read = admit(3 + owner.length + endpoint.declaration.length);
              if (read !== null) return read;
              const applied = lineage.get(owner);
              if (applied === undefined) return invalid("An implemented member belongs to the actual class hierarchy.");
              const scope = scopeOf(endpoint.declaration);
              if (scope.methodParameters.length !== 0) return null;
              const exact = methodBindings(applied.bindings, [], scope, admit);
              if (exact.kind !== "complete") return exact;
              if (exact.value === null) return invalid("An implemented interface member needs its own declaring bindings.");
              const bounds = admit(1, 2);
              if (bounds !== null) return bounds;
              return offer({ body: selected.value.endpoint.body, bindings: { kind: "instantiated", bindings: exact.value } },
                readSignature(source.types, endpoint.signature), applied.type === type ? null : reached);
            };
            const stop = member.kind === "method" && slot.kind === "method" ? retain(member, "method")
              : member.kind === "accessor" && slot.kind !== "method"
                ? (slot.readOrigins.length !== 0 ? retain(member, "getter") : null) ?? (slot.writeOrigins.length !== 0 ? retain(member, "setter") : null) : null;
            if (stop !== null) return stop;
          }
          return null;
        } });
      if (scan !== null) return scan;
    }
    return null;
  };
  return {
    exposedDeclaration: (node: DeclarationClass) => rootDeclaration(node, true),
    exposedDeclarations: () => exposedClasses,
    internalDeclarations: () => internalClasses,
    tested(target: ItemNodeRef): DataflowStop | null {
      const query = admit(2 + target.owner.length, 1);
      if (query !== null) return query;
      const declaration = sources.nodeOf({ kind: "item", value: target });
      if (declaration?.kind !== "ClassDeclaration" || declaration.tsonic.definition !== target.owner || declaration.id !== target.node)
        return invalid("A class predicate requires its selected authored declaration.");
      const retained = requireDeclaration(declaration, true, false);
      return typeof retained === "boolean" ? null : retained;
    },
    allocated(construction: TirClassConstruction): DataflowStop | null {
      const fields = admit(2);
      if (fields !== null) return fields;
      const receiver = construction.receiver;
      const declaration = receiver.declaration;
      const lookup = admit(declaration.owner.length);
      if (lookup !== null) return lookup;
      const node = sources.nodeOf({ kind: "item", value: declaration });
      if (node?.kind !== "ClassDeclaration" && node?.kind !== "ClassExpression")
        return invalid("An authored allocation requires its own class declaration.");
      if (node.heritageClauses === null) return rootDeclaration(node, false);
      return include(node, receiver.storage, false, () => {
        const target = construction.decision.target;
        return target.inherited[0]?.bindings ?? target.bindings;
      });
    },
    exposed(body: TirBody): DataflowStop | null {
      if (!source.hasClassDeclarations || body.root.kind === "SourceFile") return null;
      return visitDeclaredInstances<DataflowStop>(source.types, { kind: "signature", identity: body.signature },
        { work: admit, retain: count => admit(0, count) }, (type, definition) => {
          const node = authoredInstanceClass(source, sources, definition, invalid);
          if (node === null) return null;
          return node.heritageClauses === null ? rootDeclaration(node, true) : include(node, type, true, () => body.lexicalBindings);
        });
    },
  };
}

export function inheritedMemberSlot(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount, body: TirBody, classOwner: DefId,
  unit: UnitRequest, heritageOf: (request: ClassHeritageRequest) => DataflowResult<ClassHeritage>,
  invalid: (message: string) => never): DataflowResult<AuthoredMemberSlot | null> {
  const missing: DataflowResult<null> = { kind: "complete", value: null };
  const receiver = body.receiver;
  if (receiver === undefined || receiver.role === "object-method") return missing;
  const admit: Admit = (work = 1, records = 0) => chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records));
  const start = admit(2 + body.owner.length + classOwner.length);
  if (start !== null) return start;
  const site = sources.declarationSourceOf(body.owner);
  const member = site === null ? null : sources.nodeOf(site);
  if (member?.kind !== "MethodDeclaration" && member?.kind !== "GetAccessor" && member?.kind !== "SetAccessor"
    || member.tsonic.body !== body.body || member.tsonic.parent !== classOwner)
    return missing;
  const role = member.kind === "MethodDeclaration" ? "method" : member.kind === "GetAccessor" ? "getter" : "setter";
  const scopeOf = (definition: DefId) => source.descriptions.get(definition)?.generics
    ?? invalid("An inherited method slot belongs to an admitted class or method declaration.");
  const classBindings = prepareClassBindings(body.lexicalBindings, scopeOf, admit, invalid);
  let instance = receiver.storage;
  let selected: Implementation | null = null;
  const initial = admit(1, 1);
  if (initial !== null) return initial;
  const visited = new Set<TyId>();
  for (;;) {
    const row = admit(2, 1);
    if (row !== null) return row;
    const term = readType(source.types, instance);
    if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null || visited.has(instance)) return missing;
    visited.add(instance);
    const identity = admit(term.definition.length);
    if (identity !== null) return identity;
    const bindings = classBindings(instance, term.definition, term.arguments);
    if ("kind" in bindings) return bindings;
    if (selected !== null && selected.owner === term.definition) {
      const endpoint = selected.endpoint;
      if (endpoint.body === null) return missing;
      const actual = methodBindings(bindings, body.lexicalBindings.methodBindings, scopeOf(endpoint.declaration), admit);
      if (actual.kind !== "complete" || actual.value === null) return actual.kind === "complete" ? missing : actual;
      const retain = admit(1, 3);
      if (retain !== null) return retain;
      return { kind: "complete", value: { kind: "override", definition: endpoint.declaration,
        body: { body: endpoint.body, bindings: { kind: "instantiated", bindings: actual.value } } } };
    }
    const read = admitBindingIdentity(bindings, account) ?? admit(1, 1);
    if (read !== null) return read;
    const result = heritageOf({ declaration: term.definition, instance, bindings });
    if (result.kind !== "complete") return result;
    const edge = result.value;
    if (edge.kind !== "base") return missing;
    if (edge.instance !== instance || edge.declaration.owner !== term.definition) return invalid("An inherited method needs its own applied base.");
    instance = edge.base;
    if (selected !== null) continue;
    const next = readType(source.types, instance);
    if (next.kind !== "declared" || next.facet !== "instance" || next.extent !== null) return missing;
    const implementation = inheritedDeclaration(source, sources, unit, term.definition, next.definition, body.owner, role, admit, invalid);
    if (implementation.kind !== "complete") return implementation;
    if (implementation.value === "new") {
      const retained = admit(0, 1);
      return retained ?? { kind: "complete", value: { kind: "new" } };
    }
    selected = implementation.value;
    if (selected === null) return missing;
  }
}
