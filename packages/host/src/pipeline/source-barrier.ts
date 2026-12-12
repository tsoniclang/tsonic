import type { CheckedArrayIteratorOf, CheckedArrayMemberOf, DeclsModule, DefinitionDescription, DefinitionExport, NativePropertySources } from "../decls/contract.js";
import type { CheckerDiagnosticRef, Result } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, DefinitionPath, LibraryExportIdentity, ModuleId, NodeId } from "../ids/contract.js";
import { decodeBodyId } from "../ids/index.js";
import type { LowerDeps, LoweredModule, ModuleDefinitions, ModuleExports, ModuleSourceOccurrence, NativeArrayApplicationSource, RawInterfaceGroupEvidence, RawModule, RawNodeRef, RawProviderDeclaration } from "../front/contract.js";
import type { CheckedPhase, EnumDeclaration, HirBindingViews, HirCallableFamilyMember, HirDeclarationScopes } from "../ir-hir/contract.js";
import { checkedInterfacePropertyAccess, createModuleBindingViews, deriveDeclarationScopes, indexSyntaxTree, resolveModuleExport } from "../ir-hir/index.js";
import type { AdmittedNativeGuarantee, LibraryMember, ProviderLibraryDocument, ProviderLibraryOrigin } from "../libraries/contract.js";
import type { NativeNominalRecord } from "../ir-program/contract.js";
import { bindProviderLibraries } from "../libraries/index.js";
import type { CheckedClassDescription, CheckedInterfaceDescription, ClassDescriptionOf, InterfaceDeclarationSlots, MemberDescriptionRecipe, MemberOrigin, NativeResultLocation, NominalDefinition, ReceiverAccess, TypeGraphDeps, TypeInterner, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep, createTypeInterner, createTypePublicationWork, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { PackageModule } from "../snapshot/contract.js";
import type { HostAnalysisInputs } from "./contract.js";
import { checkedSourceViews } from "./checked-inputs.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import { nativePropertySource, providerStorageMembers } from "./provider-members.js";
import { pipelineWiring } from "./wiring.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

export interface SourceModule extends DeclsModule {
  readonly role: PackageModule["role"];
}

export interface EnumSource {
  readonly module: SourceModule;
  readonly declaration: EnumDeclaration<CheckedPhase>;
}

export interface SourceBarrier extends HirBindingViews {
  readonly optionalPropertyStorageOf: NonNullable<LoweredModule["optionalPropertyStorageOf"]>;
  readonly checked: CheckedSourceViews;
  readonly modules: readonly SourceModule[];
  readonly types: TypeInterner;
  readonly typeWork: TypePublicationWork;
  readonly descriptions: ReadonlyMap<DefId, DefinitionDescription>;
  readonly enums: readonly EnumSource[];
  readonly enumInitializers: ReadonlySet<BodyId>;
  readonly layoutOperands: ReadonlySet<BodyId> | null;
  readonly definitionPaths: ReadonlyMap<DefId, DefinitionPath>;
  readonly nominalOf: (definition: DefId) => NominalDefinition | null;
  readonly interfaceDescriptionOf: (definition: DefId) => CheckedInterfaceDescription | null;
  readonly classDescriptionOf: ClassDescriptionOf;
  readonly hasClassDeclarations: boolean;
  readonly classesWithOpenCode: ReadonlySet<DefId> | null;
  readonly checkedArrayMemberOf: CheckedArrayMemberOf;
  readonly checkedArrayIteratorOf: CheckedArrayIteratorOf;
  readonly nativeGuaranteeOf: (declaration: DefId) => AdmittedNativeGuarantee | null;
  readonly nativeNominals: ReadonlyMap<DefId, NativeNominalRecord> | null;
  readonly nativeFieldOf: ((field: DefId) => LibraryExportIdentity | null) | null;
  readonly nativeProperties: NativePropertySources | null;
  readonly nativePropertyProviderOf: ((definition: DefId) => LibraryExportIdentity | null) | null;
  readonly nativeFieldHoldingOf: ((field: DefId, receiver: DefId) => ReceiverAccess | null) | null;
  readonly nativeSignatureOf: ((declaration: DefId) => LibraryExportIdentity | null) | null;
  readonly nativeResultLocationOf: ((declaration: DefId) => NativeResultLocation | null) | null;
  readonly nativeMethodHoldingOf: ((method: DefId, receiver: DefId) => ReceiverAccess | null) | null;
  readonly callableFamilyOf: (declaration: DefId) => HirCallableFamilyMember | null;
}

type InterfaceGroup = Extract<NominalDefinition, { readonly kind: "merged-interface" }>
  | (InterfaceDeclarationSlots & { readonly kind: "single-interface" });

function sameGroup(left: InterfaceGroup, right: InterfaceGroup): boolean {
  return left.definitions.length === right.definitions.length && left.slots.length === right.slots.length
    && left.definitions.every((definition, index) => right.definitions[index] === definition)
    && left.slots.every((slot, index) => {
      const other = right.slots[index];
      return other !== undefined && other.scope === slot.scope && other.parameters.length === slot.parameters.length
        && slot.parameters.every((parameter, position) => other.parameters[position] === parameter);
    });
}

export function captureSourceBarrier(inputs: HostAnalysisInputs): Result<SourceBarrier> {
  const front = pipelineWiring.front;
  const capture = { extensions: inputs.extensions, navigationCapture: inputs.limits.navigationCapture,
    literalCapture: inputs.limits.evaluation };
  const opened = front.openCheckedProgram(capture, inputs.snapshot);
  if (opened.kind === "refused") return opened;
  const set = front.captureProgramModules(capture, opened.value);
  const raw = new Map<ModuleId, RawModule>();
  const definitions = new Map<ModuleId, ModuleDefinitions>();
  const paths = new Map<DefId, DefinitionPath>();
  const documents = new Map<ModuleId, { readonly text: string; readonly role: PackageModule["role"] }>();
  const fileText = new Map(inputs.snapshot.source.input.packages.files.map(file => [file.path, file.text]));
  const snapshotModules = new Map(inputs.snapshot.source.input.packages.modules.map(module => [module.id, module]));
  const captured = front.captureModules(capture, opened.value, set.modules.map(entry =>
    entry.kind === "snapshot" ? entry.module : entry.document.module));
  if (captured.kind === "refused") return captured;
  for (let position = 0; position < set.modules.length; ++position) {
    const entry = set.modules[position];
    if (entry === undefined) return fail("The actual opened module inventory must be dense.");
    const module = entry.kind === "snapshot" ? entry.module : entry.document.module;
    const moduleCapture = captured.value[position];
    if (moduleCapture?.module !== module) return fail("Raw capture must retain the actual opened module at its position.");
    if (raw.has(module)) return fail("The actual opened module inventory cannot repeat a module identity.");
    raw.set(module, moduleCapture);
    if (entry.kind === "session-document") documents.set(module, { text: entry.document.text, role: "declaration" });
    else {
      const receipt = snapshotModules.get(module);
      const text = receipt === undefined ? undefined : fileText.get(receipt.path);
      if (receipt === undefined || text === undefined) return fail("Every captured snapshot module needs its actual document and role.");
      documents.set(module, { text, role: receipt.role });
    }
  }
  const componentRoots = new Map<ModuleId, RawNodeRef[]>();
  const request = (root: RawNodeRef): void => {
    if (!raw.has(root.module)) return fail("A captured source occurrence must belong to the actual captured program module inventory.");
    const requested = componentRoots.get(root.module) ?? [];
    requested.push(root);
    componentRoots.set(root.module, requested);
  };
  for (const captured of raw.values()) {
    for (const component of captured.types.components) request(component.root);
    for (const row of captured.types.types) {
      if (row.form.kind !== "available") continue;
      const form = row.form.value;
      const path = captured.types.components[row.component]?.path;
      if (form.kind === "conditional" && form.application === null && path?.step.kind === "member") {
        request(path.step.declaration);
        request(form.operator);
      }
      if (row.alias.kind !== "available" || row.alias.value === null) continue;
      if (form.kind !== "indexed-access" && form.kind !== "indexed-alias-dependency") continue;
      request(row.alias.value.declaration);
      if (form.operator !== null) request(form.operator);
    }
    for (const signature of captured.types.signatures) {
      const receiver = signature.receiver.kind === "available" ? signature.receiver.value?.declaration : null;
      if (receiver != null) request(receiver);
    }
    for (const list of captured.types.candidates) for (const candidate of list.candidates) {
      const application = candidate.application;
      if (application.kind !== "call" || application.receiver === null) continue;
      const declaration = captured.types.signatures[candidate.offer]?.declaration;
      if (declaration != null) request(declaration);
    }
    for (const entry of captured.exports) if (entry.typeOnlyStar !== null) request(entry.typeOnlyStar);
    for (const table of captured.types.members) for (const member of table.members) {
      for (const origin of member.origins) {
        if (origin.kind === "source-member") request(origin.occurrence);
        else if (origin.kind === "spread") request(origin.declaration);
      }
    }
  }
  const identified = front.lowerModuleDefinitions({ componentRootsOf: module => componentRoots.get(module) ?? [] }, [...raw.values()]);
  if (identified.kind === "refused") return identified;
  for (const inventory of identified.value) {
    definitions.set(inventory.module, inventory);
    for (const row of inventory.rows) paths.set(row.definition, { module: inventory.module, segments: row.segments });
  }
  const defined = new Map<ModuleId, ReadonlyMap<NodeId, DefId>>();
  const occurrences = new Map<ModuleId, ReadonlyMap<NodeId, ModuleSourceOccurrence>>();
  for (const [module, rows] of definitions) {
    defined.set(module, new Map(rows.rows.map(row => [row.node, row.definition])));
    occurrences.set(module, new Map(rows.sourceOccurrences.map(row => [row.node, row])));
  }
  const definitionOf = (reference: RawNodeRef): DefId => defined.get(reference.module)?.get(reference.node)
    ?? fail("A declaration projection must name its genuine complete F1 row.");
  const exported = new Map<ModuleId, ModuleExports>();
  const types = createTypeInterner();
  const typeWork = createTypePublicationWork(inputs.limits.instantiation);
  const lowering: LowerDeps = {
    types,
    definitionOf, sourceOccurrenceOf: reference => occurrences.get(reference.module)?.get(reference.node) ?? null,
    exportsOf: module => exported.get(module) ?? null,
    sourceTextOf: module => documents.get(module)?.text ?? fail("A source projection cannot borrow another module's text."),
    typeExpansion: inputs.limits.instantiation.typeExpansion,
    typeWork,
    literalCapture: inputs.limits.evaluation,
  };
  for (const [module, captured] of raw) {
    const result = front.lowerModuleExports(lowering, captured);
    if (result.kind === "refused") return result;
    exported.set(module, result.value);
  }
  const views = createModuleBindingViews(Array.from(exported.values(), module => module.bindings));
  const checked = new Map<ModuleId, LoweredModule>();
  const checkedLowering = { ...lowering, checkedBindings: views,
    checkerDiagnosticOf: (reference: CheckerDiagnosticRef) => checked.get(reference.module)?.module.checkerDiagnostics[reference.index] ?? null };
  const modules: SourceModule[] = [];
  for (const [module, captured] of raw) {
    const result = front.lowerModule(checkedLowering, captured);
    if (result.kind === "refused") return result;
    checked.set(module, result.value);
    const document = documents.get(module);
    if (document === undefined) return fail("A checked module retains its actual captured document and role.");
    modules.push({ module: result.value.module, nodes: indexSyntaxTree(result.value.module.tree), role: document.role });
  }
  const sources = checkedSourceViews(modules);
  const optionalPropertyStorageOf: SourceBarrier["optionalPropertyStorageOf"] = (node, unit) => {
    const reader = checked.get(node.origin.module)?.optionalPropertyStorageOf;
    if (reader == null) return fail("An optional property must belong to its checked source module.");
    return reader(node, unit);
  };
  const scopes = new Map<ModuleId, HirDeclarationScopes>();
  for (const { module, nodes } of modules) scopes.set(module.module, deriveDeclarationScopes(module, nodes));
  const scopesOf = (definition: DefId): HirDeclarationScopes | null => {
    const path = paths.get(definition);
    return path === undefined ? null : scopes.get(path.module) ?? null;
  };
  const bindingScopeOf = (definition: DefId) => scopesOf(definition)?.bindingScopeOf(definition) ?? null;
  const groups = new Map<DefId, InterfaceGroup>();
  const interfaceDescriptions = new Map<InterfaceGroup, CheckedInterfaceDescription>();
  const exactGroups = new Map<RawInterfaceGroupEvidence, InterfaceGroup>();
  const retainDescription = (group: InterfaceGroup, recipe: MemberDescriptionRecipe | undefined): void => {
    if (recipe === undefined) return;
    const previous = interfaceDescriptions.get(group);
    if (previous !== undefined && previous.recipe !== recipe)
      return fail("One checked declaration group cannot supply different neutral descriptions.");
    if (previous === undefined) interfaceDescriptions.set(group, { group, recipe });
  };
  for (const captured of raw.values()) {
    const groupRows = captured.types.interfaceGroups;
    const completed = checked.get(captured.module)?.interfaceDescriptions ?? fail("A captured module must have its actual lowered descriptions.");
    const localDescriptions = new Map<number, MemberDescriptionRecipe>();
    for (const row of completed) {
      const stop = admitTypePublicationStep(typeWork);
      if (stop !== null) return refuseTypeConstruction(typeWork, stop, captured.tree.origin,
        { query: "checkedInterfaceGroups", key: [captured.module, row.ordinal] });
      if (localDescriptions.has(row.ordinal)) return fail("A completed neutral description cannot be repeated in its own source.");
      localDescriptions.set(row.ordinal, row.recipe);
    }
    for (let position = 0; position < groupRows.length; ++position) {
      const admit = (count = 1) => {
        const stopped = admitTypePublicationStep(typeWork, count);
        const module = checked.get(captured.module)?.module;
        return stopped === null ? null : refuseTypeConstruction(typeWork, stopped,
          module?.tree.origin ?? fail("A captured type group must belong to its checked source."),
          { query: "checkedInterfaceGroups", key: [captured.module, position] });
      };
      const stopped = admit();
      if (stopped !== null) return stopped;
      const group = groupRows[position];
      if (group === undefined || group.ordinal !== position) return fail("A captured type group must retain its actual dense position.");
      const evidence = group.evidence;
      const recipe = localDescriptions.get(position);
      const exact = exactGroups.get(evidence);
      if (exact !== undefined) { retainDescription(exact, recipe); continue; }
      const definitionsInGroup: DefId[] = [];
      for (let index = 0; index < evidence.declarations.length; ++index) {
        const step = admit();
        if (step !== null) return step;
        const reference = evidence.declarations[index];
        if (reference === undefined) return fail("A merged interface retains every original fragment.");
        const definition = definitionOf(reference);
        const node = sources.nodeOf({ kind: "item", value: { owner: definition, node: reference.node } });
        if (node?.kind !== "InterfaceDeclaration" || node.tsonic.definition !== definition)
          return fail("A merged interface fragment must name its actual independent checked declaration.");
        definitionsInGroup.push(definition);
      }
      const slots: InterfaceGroup["slots"][number][] = [];
      let local = 0;
      for (let index = 0; index < evidence.slots.length; ++index) {
        const step = admit();
        if (step !== null) return step;
        const slot = evidence.slots[index];
        if (slot === undefined || slot.scope === "outer" && local !== 0)
          return fail("A merged interface retains its outer and local slots in native order.");
        const parameters: DefId[] = [];
        for (let parameter = 0; parameter < slot.parameters.length; ++parameter) {
          const paid = admit();
          if (paid !== null) return paid;
          const reference = slot.parameters[parameter];
          if (reference === undefined) return fail("A merged interface retains every actual parameter declaration.");
          const definition = definitionOf(reference);
          const node = sources.nodeOf({ kind: "item", value: { owner: definition, node: reference.node } });
          if (node?.kind !== "TypeParameter" || node.tsonic.parameter.declaration !== definition)
            return fail("A merged interface parameter must name its actual checked binder.");
          parameters.push(definition);
        }
        for (let fragment = 0; fragment < definitionsInGroup.length; ++fragment) {
          const paid = admit();
          if (paid !== null) return paid;
          const definition = definitionsInGroup[fragment];
          const scope = definition === undefined ? null : bindingScopeOf(definition);
          if (scope === null) return fail("A merged interface fragment must retain its actual parameter scope.");
          if (slot.scope === "local") {
            if (parameters.length !== definitionsInGroup.length || scope.classParameters[local] !== parameters[fragment])
              return fail("A merged interface local slot must pair the actual parameter of every fragment.");
          } else {
            const allowed = scope.capturedParameters;
            const cost = admit(allowed.length * parameters.length);
            if (cost !== null) return cost;
            if (!parameters.some(parameter => allowed.includes(parameter)))
              return fail("A merged interface outer slot must remain in the actual checked lexical scope.");
          }
        }
        if (slot.scope === "local") ++local;
        slots.push({ scope: slot.scope, parameters });
      }
      if (definitionsInGroup.length === 0) return fail("An interface description retains its actual declaring inventory.");
      const result: InterfaceGroup = definitionsInGroup.length === 1
        ? { kind: "single-interface", definitions: definitionsInGroup, slots }
        : { kind: "merged-interface", definitions: definitionsInGroup, slots };
      let prior: InterfaceGroup | undefined;
      for (const definition of definitionsInGroup) {
        const step = admit();
        if (step !== null) return step;
        if (bindingScopeOf(definition)?.classParameters.length !== local)
          return fail("A merged interface application must retain all local slots of every actual fragment.");
        const recorded = groups.get(definition);
        if (recorded === undefined) continue;
        if (prior !== undefined && recorded !== prior) return fail("Completed merged interface groups cannot overlap.");
        prior = recorded;
      }
      const remember = admit();
      if (remember !== null) return remember;
      if (prior !== undefined) {
        const step = admit(definitionsInGroup.length + slots.length + slots.reduce((count, slot) => count + slot.parameters.length, 0));
        if (step !== null) return step;
        if (!sameGroup(prior, result)) return fail("Repeated capture must retain one exact checked declaration group.");
      } else for (const definition of definitionsInGroup) groups.set(definition, result);
      const authority = prior ?? result;
      exactGroups.set(evidence, authority);
      retainDescription(authority, recipe);
    }
  }
  const nominalOf = (definition: DefId) => {
    const group = groups.get(definition);
    return group?.kind === "merged-interface" ? group : scopesOf(definition)?.nominalOf(definition) ?? null;
  };
  const interfaceDescriptionOf = (definition: DefId): CheckedInterfaceDescription | null => {
    const group = groups.get(definition);
    return group === undefined ? null : interfaceDescriptions.get(group) ?? null;
  };
  let classDescriptions: Map<DefId, Map<CheckedClassDescription["facet"], CheckedClassDescription>> | null = null;
  let classesWithOpenCode: Set<DefId> | null = null;
  const registerOpenClass = (definition: DefId) => {
    const lookup = admitTypePublicationStep(typeWork, 1 + definition.length);
    if (lookup !== null || classesWithOpenCode?.has(definition)) return lookup;
    const retain = admitTypePublicationStep(typeWork, 1 + definition.length, classesWithOpenCode === null ? 2 : 1);
    if (retain !== null) return retain;
    (classesWithOpenCode ??= new Set()).add(definition);
    return null;
  };
  for (const lowered of checked.values()) for (let index = 0; index < lowered.classDescriptions.length; ++index) {
    const unit = { query: "checkedClassDescriptions", key: [lowered.module.module, index] };
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return refuseTypeConstruction(typeWork, stop, lowered.module.tree.origin, unit);
    const row = lowered.classDescriptions[index];
    if (row === undefined) return fail("A checked class description inventory is dense.");
    const read = admitTypePublicationStep(typeWork, 1 + row.definition.length);
    if (read !== null) return refuseTypeConstruction(typeWork, read, lowered.module.tree.origin, unit);
    const reference = sources.declarationSourceOf(row.definition);
    const owner = reference === null ? null : sources.nodeOf(reference);
    if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== row.definition)
      return fail("A checked class description must name its actual class definition.");
    const parameters = owner.tsonic.parameters;
    const arity = row.facet === "instance" ? parameters.length : 0;
    if (row.parameters.length !== arity)
      return fail("A class facet must retain its exact checked parameter inventory.");
    for (let position = 0; position < row.parameters.length; ++position) {
      const next = admitTypePublicationStep(typeWork);
      if (next !== null) return refuseTypeConstruction(typeWork, next, owner.origin, unit);
      if (row.parameters[position] !== parameters[position]?.declaration)
        return fail("A class description must retain its own ordered checked binders.");
    }
    if (arity !== 0) {
      const retained = registerOpenClass(row.definition);
      if (retained !== null) return refuseTypeConstruction(typeWork, retained, owner.origin, unit);
    }
    const previous = classDescriptions?.get(row.definition);
    if (previous?.has(row.facet) === true) return fail("One checked class facet has one native description.");
    const keep = admitTypePublicationStep(typeWork, 1, classDescriptions === null ? 4 : previous === undefined ? 3 : 1);
    if (keep !== null) return refuseTypeConstruction(typeWork, keep, owner.origin, unit);
    const catalogue = classDescriptions ??= new Map();
    const facets = previous ?? new Map<CheckedClassDescription["facet"], CheckedClassDescription>();
    if (previous === undefined) catalogue.set(row.definition, facets);
    facets.set(row.facet, row);
  }
  const classDescriptionOf: ClassDescriptionOf = (definition, facet) => classDescriptions?.get(definition)?.get(facet) ?? null;
  const table = viewTypes(types);
  function arrayDescription(row: NativeArrayApplicationSource, admit: (work: number, records: number) => TypePublicationStop | null):
    CheckedInterfaceDescription | TypePublicationStop {
    const groupRead = admit(1, 0);
    if (groupRead !== null) return groupRead;
    const application = row.application;
    const group = application.kind === "single" ? groups.get(application.declaration) : exactGroups.get(application.evidence);
    const description = group === undefined ? undefined : interfaceDescriptions.get(group);
    const slot = description?.group.slots[0];
    if (description === undefined || description.group.slots.length !== 1 || slot?.scope !== "local"
      || slot.parameters.length !== description.group.definitions.length
      || application.kind === "single" && (group?.kind !== "single-interface" || description.group.definitions.length !== 1
        || description.group.definitions[0] !== application.declaration || slot.parameters[0] !== application.parameter))
      return fail("A native array selection must borrow its actual checked interface application and sole ordered slot.");
    const carrierRead = admit(1, 0);
    if (carrierRead !== null) return carrierRead;
    const carrier = table.terms[row.carrier];
    if (carrier?.kind !== "array" || carrier.element !== row.element || carrier.readonly !== row.readonly)
      return fail("A checked array selection must preserve its verified application independently of the canonical carrier.");
    return description;
  }
  const checkedArrayMemberOf: CheckedArrayMemberOf = (selection, admit) => {
    const accessRead = admit(1, 0);
    if (accessRead !== null) return accessRead;
    const { occurrence, receiver, origin } = selection;
    const body = sources.bodies.get(occurrence.body);
    const node = sources.nodeOf({ kind: "body", value: occurrence });
    if (body === undefined || node?.kind !== "PropertyAccessExpression" || receiver.body !== occurrence.body
      || node.origin.module !== origin.module || node.origin.start !== origin.start || node.origin.length !== origin.length)
      return { kind: "unavailable" };
    const receiverRead = admit(1, 0);
    if (receiverRead !== null) return receiverRead;
    if (node.expression !== sources.nodeOf({ kind: "body", value: receiver })) return { kind: "unavailable" };
    const producerRead = admit(1, 0);
    if (producerRead !== null) return producerRead;
    const module = paths.get(body.owner)?.module;
    const row = module === undefined ? null : checked.get(module)?.nativeArrayMemberOf(node.id) ?? null;
    if (row?.node !== node) return { kind: "unavailable" };
    const { arms } = row;
    const payload = node.tsonic;
    if (payload.role !== "value" && payload.role !== "assignment-target" ||
      (payload.role === "value" ? "read" : payload.access) !== arms.access)
      return fail("A selected native member must retain its actual checked access role.");
    const main = arms.access === "write" ? arms.write : arms.read;
    if (selection.declaration !== main) return { kind: "unavailable" };
    const originRead = admit(1, 0);
    if (originRead !== null) return originRead;
    const matches = (origins: readonly MemberOrigin[], declaration: DefId): boolean =>
      origins.length === 1 && origins[0]?.kind === "declared" && origins[0].declaration === declaration;
    if (payload.origins.kind !== "available" || !matches(payload.origins.value, main))
      return fail("A selected native member must retain its actual checked declaration.");
    if (arms.access !== "read") {
      const writeRead = admit(1, 0);
      if (writeRead !== null) return writeRead;
      const step = payload.role === "assignment-target" && payload.place.kind === "available" ? payload.place.value.step : null;
      if (step?.kind !== "member" || !matches(step.origins, arms.write))
        return fail("A writable native member must retain its independently checked write origin.");
    }
    const description = arrayDescription(row, admit);
    if ("kind" in description) return description;
    const finish = admit(1, 1);
    if (finish !== null) return finish;
    return { kind: "complete", value: { occurrence, receiver, carrier: row.carrier, element: row.element,
      readonly: row.readonly, description, arms } };
  };
  const checkedArrayIteratorOf: CheckedArrayIteratorOf = (selection, admit) => {
    const read = admit(2, 0);
    if (read !== null) return read;
    if (selection.role !== "acquire") return { kind: "unavailable" };
    const { occurrence } = selection;
    const body = sources.bodies.get(occurrence.body);
    const loop = sources.nodeOf({ kind: "body", value: occurrence });
    if (body === undefined || loop?.kind !== "ForOfStatement" || loop.origin !== selection.origin)
      return { kind: "unavailable" };
    const fetch = admit(2, 0);
    if (fetch !== null) return fetch;
    const module = paths.get(body.owner)?.module;
    const row = module === undefined ? null : checked.get(module)?.nativeArrayIteratorOf(loop.id) ?? null;
    if (row?.node !== loop) return { kind: "unavailable" };
    const description = arrayDescription(row, admit);
    if ("kind" in description) return description;
    const finish = admit(1, 2);
    if (finish !== null) return finish;
    return { kind: "complete", value: { loop, carrier: row.carrier, element: row.element, readonly: row.readonly,
      description, declaration: row.declaration } };
  };
  let callableFamilies: Map<DefId, HirCallableFamilyMember> | null = null;
  for (const { module } of modules) {
    const families = module.callableFamilies;
    if (families.length === 0) continue;
    const unit = { query: "checkedCallableFamilies", key: module.module };
    for (let position = 0; position < families.length; position += 1) {
      const cut = admitTypePublicationStep(typeWork);
      if (cut !== null) return refuseTypeConstruction(typeWork, cut, module.tree.origin, unit);
      const family = families[position];
      if (family === undefined) return fail("A checked callable family inventory must be dense.");
      const implementation = family.implementation;
      const keep = admitTypePublicationStep(typeWork, implementation.length, callableFamilies === null ? 3 : 2);
      if (keep !== null) return refuseTypeConstruction(typeWork, keep, module.tree.origin, unit);
      const owners = callableFamilies ??= new Map<DefId, HirCallableFamilyMember>();
      if (owners.has(implementation)) return fail("A checked implementation belongs to one actual callable family.");
      owners.set(implementation, { kind: "implementation", family });
      for (let ordinal = 0; ordinal < family.headers.length; ordinal += 1) {
        const row = admitTypePublicationStep(typeWork);
        if (row !== null) return refuseTypeConstruction(typeWork, row, module.tree.origin, unit);
        const declaration = family.headers[ordinal];
        if (declaration === undefined) return fail("A checked callable family retains each authored header.");
        const admitted = admitTypePublicationStep(typeWork, declaration.length, 2);
        if (admitted !== null) return refuseTypeConstruction(typeWork, admitted, module.tree.origin, unit);
        if (owners.has(declaration)) return fail("A checked header belongs to one actual callable family.");
        owners.set(declaration, { kind: "header", ordinal, family });
      }
    }
  }
  const exportNames = new Map<ModuleId, Map<DefId, DefinitionExport[]>>();
  for (const module of modules) for (const entry of module.module.exports) {
    const resolution = resolveModuleExport(views, entry).target;
    if (resolution.kind === "available" && (resolution.value.kind === "module" || resolution.value.kind === "unresolved")) continue;
    if (resolution.kind !== "available" || resolution.value.kind !== "declarations")
      return fail("The public external-entry projection needs the actual completed exported declaration group.");
    for (const definition of resolution.value.definitions) {
      const declaringModule = paths.get(definition)?.module;
      if (declaringModule === undefined) return fail("An exported declaration must belong to its actual assigned module.");
      let definitions = exportNames.get(declaringModule);
      if (definitions === undefined) {
        definitions = new Map();
        exportNames.set(declaringModule, definitions);
      }
      const previous = definitions.get(definition);
      const name = { module: module.module.module, name: entry.name };
      if (previous === undefined) definitions.set(definition, [name]);
      else previous.push(name);
    }
  }
  const descriptions = new Map<DefId, DefinitionDescription>();
  let hasInterfaceProperties = false;
  const enums: EnumSource[] = [];
  const enumInitializers = new Set<BodyId>();
  let layoutOperands: Set<BodyId> | null = null;
  for (const module of modules) {
    const captured = raw.get(module.module.module);
    if (captured !== undefined && captured.types.memoryDescriptors.length !== 0) {
      for (const checked of module.module.bodies) {
        const path = decodeBodyId(checked.body);
        if (path.kind === "decoded" && path.value.role === "layout-operand") (layoutOperands ??= new Set()).add(checked.body);
      }
    }
    const names = Array.from(exportNames.get(module.module.module) ?? [], ([definition, exports]) => ({ definition, exports }));
    const declarationScopes = scopes.get(module.module.module) ?? fail("Every verified module needs its actual checked declaration scopes.");
    const described = pipelineWiring.decls.describeDefinitions(module, declarationScopes, names);
    for (const row of described.definitions) {
      descriptions.set(row.definition, row);
      if (row.kind === "MethodDeclaration" && row.visibility !== null && row.bodies.length !== 0 && row.generics.methodParameters.length !== 0) {
        const owner = row.parent;
        if (owner !== null && row.generics.selfOwners.at(-1) === owner) {
          const retained = registerOpenClass(owner);
          if (retained !== null) return refuseTypeConstruction(typeWork, retained, module.module.tree.origin,
            { query: "checkedClassDescriptions", key: [module.module.module, row.definition] });
        }
      }
      if (row.kind === "PropertySignature" && module.role === "source" && inputs.snapshot.nativeFacts.nominalReferenceView === "preserve-reference")
        hasInterfaceProperties = true;
      if (row.kind !== "EnumDeclaration") continue;
      const reference = sources.declarationSourceOf(row.definition);
      const declaration = reference === null ? null : sources.nodeOf(reference);
      if (declaration?.kind !== "EnumDeclaration" || declaration.tsonic.definition !== row.definition)
        return fail("A described enum requires its actual checked declaration.");
      enums.push({ module, declaration });
      for (const member of declaration.members.nodes) {
        const body = member.tsonic.initializer;
        if (body !== null) {
          if (enumInitializers.has(body) || sources.bodies.get(body)?.root !== member.initializer)
            return fail("An enum initializer belongs to its one actual declaration and expression.");
          enumInitializers.add(body);
        }
      }
    }
  }
  const libraryDocuments: ProviderLibraryDocument[] = [];
  let nativeSignatures: Map<DefId, RawProviderDeclaration> | null = null;
  let hasNativeResultLocation = false;
  let nativeNominals: Map<DefId, NativeNominalRecord> | null = null;
  let nativeFields: Map<DefId, LibraryExportIdentity> | null = null;
  let nativeProperties: Map<DefId, ReturnType<typeof nativePropertySource>> | null = null;
  let propertyTypes: TypeGraphDeps | null = null;
  for (const entry of set.modules) {
    if (entry.kind !== "session-document") continue;
    const { document } = entry;
    const captured = raw.get(document.module);
    if (captured === undefined) return fail("A provider library must retain its opened source document.");
    const model = captured.providerDeclarationModel;
    if (document.artifact === "public") {
      if (model !== null || captured.providerDeclarations.length !== 0)
        return fail("A public provider import view is not a canonical declaration owner.");
      continue;
    }
    if (model?.identity !== document.provider || model.scope !== document.module)
      return fail("A canonical provider document requires its own captured declaration model.");
    const origins: ProviderLibraryOrigin[] = [];
    let members: ReadonlyMap<string, ReadonlyMap<string, LibraryMember>> | null = null;
    for (const row of captured.providerDeclarations) {
      const definition = definitionOf(row.node);
      const source = sources.nodeOf({ kind: "item", value: { owner: definition, node: row.node.node } });
      if (row.node.module !== document.module || row.identity.module !== document.provider || source === null
        || source.origin.module !== document.module || source.tsonic === null || !("core" in source.tsonic)
        || source.tsonic.core.provider.kind !== "available" || source.tsonic.core.provider.value !== definition)
        return fail("A native declaration receipt must name its original qualified checked declaration.");
      if (source.kind === "FunctionType" || source.kind === "ConstructorType") continue;
      origins.push({ identity: row.identity, definition });
      const holding = row.nominalHolding;
      if (holding !== undefined) {
        if (row.identity.memberId !== null || row.identity.signatureId !== null
          || source.kind !== "ClassDeclaration" && source.kind !== "InterfaceDeclaration")
          return fail("A native nominal holding belongs to its actual qualified declaration export.");
        const keep = admitTypePublicationStep(typeWork, 1 + definition.length, nativeNominals === null ? 3 : 2);
        if (keep !== null) return refuseTypeConstruction(typeWork, keep, source.origin,
          { query: "checkedNativeNominals", key: document.module });
        const nominals: Map<DefId, NativeNominalRecord> = nativeNominals ??= new Map();
        if (nominals.has(definition)) return fail("An admitted native nominal has one canonical declaration identity.");
        nominals.set(definition, { definition, provider: row.identity, holding });
      }
      if (row.identity.signatureId !== null) {
        const keep = admitTypePublicationStep(typeWork, 1 + definition.length, nativeSignatures === null ? 2 : 1);
        if (keep !== null) return refuseTypeConstruction(typeWork, keep, source.origin,
          { query: "checkedNativeSignatures", key: document.module });
        const signatures: Map<DefId, RawProviderDeclaration> = nativeSignatures ??= new Map();
        if (signatures.has(definition)) return fail("An admitted provider declaration has one canonical signature identity.");
        signatures.set(definition, row);
        hasNativeResultLocation ||= row.resultLocation !== undefined;
      }
      if (source.kind === "PropertyDeclaration" && row.identity.signatureId === null && row.identity.memberId !== null) {
        const unit = { query: "checkedNativeMembers", key: document.module };
        if (members === null) {
          const inventory = providerStorageMembers(model, typeWork);
          if ("kind" in inventory) return refuseTypeConstruction(typeWork, inventory, source.origin, unit);
          members = inventory;
        }
        const { exportId, memberId } = row.identity;
        const identify = admitTypePublicationStep(typeWork, 2 + exportId.length + memberId.length);
        if (identify !== null) return refuseTypeConstruction(typeWork, identify, source.origin, unit);
        const member = members.get(exportId)?.get(memberId);
        if (member === undefined) continue;
        if (member.kind === "property") {
          const parent = source.tsonic.parent;
          const check = admitTypePublicationStep(typeWork, 2 + (parent?.length ?? 0));
          if (check !== null) return refuseTypeConstruction(typeWork, check, source.origin, unit);
          const nominal = parent === null ? undefined : nativeNominals?.get(parent);
          if (nominal === undefined) continue;
          if (nominal.provider.module !== row.identity.module || nominal.provider.exportId !== exportId)
            return fail("A native property must belong to its actual declaring export.");
          const keep = admitTypePublicationStep(typeWork, 2 + definition.length, nativeProperties === null ? 5 : 3);
          if (keep !== null) return refuseTypeConstruction(typeWork, keep, source.origin, unit);
          nativeProperties ??= new Map();
          if (nativeProperties.has(definition)) return fail("An admitted native property has one actual qualified provider declaration.");
          propertyTypes ??= { types, work: typeWork };
          nativeProperties.set(definition, nativePropertySource(propertyTypes, optionalPropertyStorageOf, definition, source, row.identity, !member.readonly,
            member.static ? "static" : nominal.holding));
          continue;
        }
        const keep = admitTypePublicationStep(typeWork, 1 + definition.length, nativeFields === null ? 2 : 1);
        if (keep !== null) return refuseTypeConstruction(typeWork, keep, source.origin, unit);
        nativeFields ??= new Map();
        if (nativeFields.has(definition)) return fail("An admitted native field has one actual qualified provider declaration.");
        nativeFields.set(definition, row.identity);
      }
    }
    libraryDocuments.push({ package: document.package, model, origins });
  }
  const admitted = bindProviderLibraries(libraryDocuments, inputs.snapshot.source.input.packages.libraryData);
  if (admitted.kind === "refused") return admitted;
  const nativeGuarantees = admitted.value.length === 0 ? null : new Map<DefId, AdmittedNativeGuarantee>();
  if (nativeGuarantees !== null) for (const guarantee of admitted.value) {
    if (nativeGuarantees.has(guarantee.declaration)) return fail("An actual canonical provider signature owns one authored guarantee.");
    nativeGuarantees.set(guarantee.declaration, guarantee);
  }
  const providerPropertyOf = nativeProperties === null ? null : (definition: DefId) => nativeProperties?.get(definition)?.provider ?? null;
  const readyProperty = (definition: DefId) => nativeProperties?.get(definition) ?? null;
  const propertySources: NativePropertySources | null = !hasInterfaceProperties && nativeProperties === null ? null : {
    ready: readyProperty,
    prepare(definition) {
      const previous = readyProperty(definition);
      if (previous !== null || !hasInterfaceProperties) return previous;
      const header = admitTypePublicationStep(typeWork, 2 + definition.length);
      if (header !== null) return header;
      const description = descriptions.get(definition);
      if (description?.kind !== "PropertySignature" || description.parent === null || snapshotModules.get(description.path.module)?.role !== "source") return null;
      const lookup = admitTypePublicationStep(typeWork, 8 + definition.length + description.parent.length);
      if (lookup !== null) return lookup;
      const reference = sources.declarationSourceOf(definition);
      const node = reference === null ? null : sources.nodeOf(reference);
      if (node?.kind !== "PropertySignature" || node.tsonic.declaration.kind !== "definition" || node.tsonic.declaration.definition !== definition
        || node.tsonic.parent !== description.parent) return null;
      const owner = sources.parentOf(node);
      if (owner?.kind !== "InterfaceDeclaration" || owner.tsonic.definition !== description.parent) return null;
      let stop: TypePublicationStop | null = null;
      const access = checkedInterfacePropertyAccess(owner, node, work => (stop = admitTypePublicationStep(typeWork, work)) === null);
      if (stop !== null || access === null) return stop;
      const keep = admitTypePublicationStep(typeWork, 2 + definition.length, 3 + (nativeProperties === null ? 1 : 0) + (propertyTypes === null ? 1 : 0));
      if (keep !== null) return keep;
      propertyTypes ??= { types, work: typeWork };
      const property = nativePropertySource(propertyTypes, optionalPropertyStorageOf, definition, node, null, access === "writable", "by-reference");
      (nativeProperties ??= new Map()).set(definition, property);
      return property;
    },
  };
  return { kind: "ok", diagnostics: opened.diagnostics,
    value: { checked: sources, modules, types, typeWork, descriptions, enums, enumInitializers, layoutOperands, definitionPaths: paths, nominalOf, interfaceDescriptionOf, classDescriptionOf,
      hasClassDeclarations: classDescriptions !== null, classesWithOpenCode,
      checkedArrayMemberOf, checkedArrayIteratorOf, optionalPropertyStorageOf,
      nativeGuaranteeOf: declaration => nativeGuarantees?.get(declaration) ?? null,
      nativeNominals,
      nativeProperties: propertySources, nativePropertyProviderOf: providerPropertyOf,
      nativeFieldOf: nativeFields === null ? null : field => nativeFields.get(field) ?? null,
      nativeFieldHoldingOf: nativeNominals === null || nativeFields === null ? null : (field, receiver) => {
        const carrier = nativeNominals.get(receiver);
        const declaration = nativeFields.get(field);
        return carrier !== undefined && declaration !== undefined
          && declaration.module === carrier.provider.module && declaration.exportId === carrier.provider.exportId ? carrier.holding : null;
      },
      nativeSignatureOf: nativeSignatures === null ? null : declaration => nativeSignatures.get(declaration)?.identity ?? null,
      nativeResultLocationOf: nativeSignatures === null || !hasNativeResultLocation ? null
        : declaration => nativeSignatures.get(declaration)?.resultLocation ?? null,
      nativeMethodHoldingOf: nativeNominals === null || nativeSignatures === null ? null : (method, receiver) => {
        const carrier = nativeNominals.get(receiver);
        const endpoint = nativeSignatures.get(method)?.identity;
        return carrier !== undefined && endpoint !== undefined && endpoint.memberId !== null
          && endpoint.module === carrier.provider.module && endpoint.exportId === carrier.provider.exportId ? carrier.holding : null;
      },
      bindingOf: views.bindingOf,
      callableFamilyOf: declaration => callableFamilies?.get(declaration) ?? null } };
}
