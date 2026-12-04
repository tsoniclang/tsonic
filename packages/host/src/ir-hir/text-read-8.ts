import type * as Hir from "./contract.js";
import type * as Ids from "../ids/contract.js";
import type * as Types from "../ir-types/contract.js";
import { literalReader, nonemptySequenceReader, recordReader, sequenceReader, unionReader } from "./text-construction.js";
import type { HirReader, ReadField } from "./text-construction.js";
import type { HirTextReaders, HirReadGroup8 } from "./text-read-model.js";
export function createReadGroup8(readers: () => HirTextReaders): HirReadGroup8 {
  const extent = <Role extends "array-extent" | "string-extent">(tag: Role) =>
    recordReader<Hir.HirCoreCarrier & { readonly role: Role; readonly value: Hir.CheckedValue; readonly selectedMember: Ids.ItemNodeRef }>("CheckedMember", read => {
      const core = read("core", readers().record_84);
      const role = read("role", literalReader([tag]));
      const value = read("value", readers().record_140);
      const selectedMember = read("selectedMember", readers().record_8);
      return { fields: [core, role, value, selectedMember],
        value: () => ({ core: core.value(), role: role.value(), value: value.value(), selectedMember: selectedMember.value() }) };
    });
  const arrayExtent = extent("array-extent");
  const stringExtent = extent("string-extent");
  const memberValue = (read: ReadField) => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_93);
      const field_value = read("value", readers().record_140);
      const field_origins = read("origins", unionReader<Hir.CapturedFact<readonly Types.MemberOrigin[]>>(() => [readers().record_161, readers().record_10]));
      const field_accessor = read("accessor", unionReader<Hir.CapturedFact<Hir.HirApplication | null>>(() => [readers().record_241, readers().record_10]));
      return { fields: [field_core, field_role, field_value, field_origins, field_accessor], value: () => ({ core: field_core.value(), role: field_role.value(), value: field_value.value(), origins: field_origins.value(), accessor: field_accessor.value() }) };
  };
  const record_240 = recordReader<Hir.CheckedMemberValue>("CheckedMember", memberValue);
  const record_241 = recordReader<{ readonly kind: "available"; readonly value: Hir.HirApplication | null; }>("available", read => {
      const field_value = read("value", unionReader<Hir.HirApplication | null>(() => [readers().scalar_null, unionReader<Hir.HirApplication>(() => [readers().record_220, readers().record_226, readers().record_227, readers().record_228])]));
      return { fields: [field_value], value: () => ({ kind: "available", value: field_value.value() }) };
    });
  const memberTarget = (read: ReadField) => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_114);
      const field_views = read("views", readers().record_141);
      const field_place = read("place", unionReader<Hir.CapturedFact<Hir.HirStoragePlace>>(() => [readers().record_213, readers().record_10]));
      const field_access = read("access", readers().literal_115);
      const field_origins = read("origins", unionReader<Hir.CapturedFact<readonly Types.MemberOrigin[]>>(() => [readers().record_161, readers().record_10]));
      const field_accessor = read("accessor", unionReader<Hir.CapturedFact<Hir.HirApplication | null>>(() => [readers().record_241, readers().record_10]));
      return { fields: [field_core, field_role, field_views, field_place, field_access, field_origins, field_accessor], value: () => ({ core: field_core.value(), role: field_role.value(), views: field_views.value(), place: field_place.value(), access: field_access.value(), origins: field_origins.value(), accessor: field_accessor.value() }) };
  };
  const record_242 = recordReader<Hir.CheckedMemberTarget>("CheckedMember", memberTarget);
  const elementKey = (read: ReadField) => read("key", unionReader<Types.MemberKey>(() =>
    [readers().record_35, readers().record_61, readers().record_63]));
  const elementValue = recordReader<Hir.CheckedNamedElement>("CheckedNamedElement", read => {
    const member = memberValue(read);
    const key = elementKey(read);
    return { fields: [...member.fields, key], value: () => ({ ...member.value(), key: key.value() }) };
  });
  const elementTarget = recordReader<Hir.CheckedNamedElement>("CheckedNamedElement", read => {
    const member = memberTarget(read);
    const key = elementKey(read);
    return { fields: [...member.fields, key], value: () => ({ ...member.value(), key: key.value() }) };
  });
  const record_243 = recordReader<Hir.NodeList<Hir.EnumMember<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_26));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_244 = recordReader<Hir.CheckedEnum>("CheckedEnum", read => {
      const field_core = read("core", readers().record_84);
      const field_parent = read("parent", unionReader<Ids.DefId | null>(() => [readers().scalar_null, readers().identity_def]));
      const field_attributes = read("attributes", sequenceReader(readers().record_13));
      const field_memory = read("memory", unionReader<Hir.CapturedFact<Hir.HirMemoryFieldCapture | Hir.HirMemoryLayoutCapture | null>>(() => [readers().record_157, readers().record_10]));
      const field_definition = read("definition", readers().identity_def);
      const field_nominal = read("nominal", readers().identity_def);
      const field_members = read("members", sequenceReader(readers().identity_def));
      return { fields: [field_core, field_parent, field_attributes, field_memory, field_definition, field_nominal, field_members],
        value: () => ({ core: field_core.value(), parent: field_parent.value(), attributes: field_attributes.value(), memory: field_memory.value(),
          definition: field_definition.value(), nominal: field_nominal.value(), members: field_members.value() }) };
    });
  const inferredStorageBound = recordReader<Hir.InferredStorageBound>("InferredStorageBound", read => {
    const type = read("type", readers().identity_t);
    const alias = read("alias", readers().identity_def);
    const sources = read("sources", unionReader<readonly Ids.LocalId[] | null>(() =>
      [readers().scalar_null, sequenceReader(readers().identity_l)]));
    return { fields: [type, alias, sources], value: () => ({ type: type.value(), alias: alias.value(), sources: sources.value() }) };
  });
  const availableInferredBound = recordReader<{ readonly kind: "available"; readonly value: Ids.TyId | Hir.InferredStorageBound }>("available", read => {
    const value = read("value", unionReader<Ids.TyId | Hir.InferredStorageBound>(() => [readers().identity_t, inferredStorageBound]));
    return { fields: [value], value: () => ({ kind: "available", value: value.value() }) };
  });
  const variableFields = (read: ReadField) => {
      const field_core = read("core", readers().record_84);
      const field_parent = read("parent", unionReader<Ids.DefId | null>(() => [readers().scalar_null, readers().identity_def]));
      const field_attributes = read("attributes", sequenceReader(readers().record_13));
      const field_memory = read("memory", unionReader<Hir.CapturedFact<Hir.HirMemoryFieldCapture | Hir.HirMemoryLayoutCapture | null>>(() => [readers().record_157, readers().record_10]));
      const field_declaration = read("declaration", unionReader<Hir.DeclarationTarget>(() => [readers().record_146, readers().record_201]));
      const field_declaredType = read("declaredType", unionReader<Hir.CapturedFact<Ids.TyId | null>>(() => [readers().record_142, readers().record_10]));
      const field_inferredTypeBound = read("inferredTypeBound", unionReader<Hir.CheckedVariable["inferredTypeBound"]>(() =>
        [readers().scalar_null, availableInferredBound, readers().record_10]));
      const field_initializer = read("initializer", unionReader<Ids.BodyId | null>(() => [readers().scalar_null, readers().identity_body]));
      return { fields: [field_core, field_parent, field_attributes, field_memory, field_declaration, field_declaredType, field_inferredTypeBound,
        field_initializer], value: () => ({ core: field_core.value(), parent: field_parent.value(), attributes: field_attributes.value(),
        memory: field_memory.value(), declaration: field_declaration.value(), declaredType: field_declaredType.value(),
        inferredTypeBound: field_inferredTypeBound.value(), initializer: field_initializer.value() }) };
  };
  const record_245 = recordReader<Hir.CheckedVariable>("CheckedVariable", variableFields);
  const patternVariable = recordReader<Hir.CheckedPatternVariable>("CheckedPatternVariable", read => {
    const core = read("core", readers().record_84);
    const parent = read("parent", readers().identity_def);
    const declaredType = read("declaredType", unionReader<Hir.CapturedFact<Ids.TyId | null>>(() => [readers().record_142, readers().record_10]));
    return { fields: [core, parent, declaredType], value: () => ({ core: core.value(), parent: parent.value(), declaredType: declaredType.value() }) };
  });
  const enumValueSource = recordReader<Hir.EnumValueSource>("EnumValueSource", read => {
    const definition = read("definition", readers().identity_def);
    const body = read("body", readers().identity_body);
    return { fields: [definition, body], value: () => ({ definition: definition.value(), body: body.value() }) };
  });
  const enumMember = recordReader<Hir.CheckedEnumMember>("CheckedEnumMember", read => {
    const variable = variableFields(read);
    const valueSource = read("valueSource", unionReader<Hir.EnumValueSource | null>(() => [readers().scalar_null, enumValueSource]));
    return { fields: [...variable.fields, valueSource], value: () => ({ ...variable.value(), valueSource: valueSource.value() }) };
  });
  const record_246 = recordReader<Hir.CheckedExport>("CheckedExport", read => {
      const field_core = read("core", readers().record_84);
      const field_target = read("target", unionReader<Hir.CapturedFact<Hir.ImportTarget | null>>(() => [readers().record_248, readers().record_10]));
      return { fields: [field_core, field_target], value: () => ({ core: field_core.value(), target: field_target.value() }) };
    });
  const record_248 = recordReader<{ readonly kind: "available"; readonly value: Hir.ImportTarget | null; }>("available", read => {
      const field_value = read("value", unionReader<Hir.ImportTarget | null>(() => [readers().scalar_null, readers().record_149, readers().record_150]));
      return { fields: [field_value], value: () => ({ kind: "available", value: field_value.value() }) };
    });
  const record_249 = recordReader<Hir.HirCoreCarrier & { readonly role: "value"; readonly value: Hir.CheckedValue; }>("CheckedInstantiation", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_93);
      const field_value = read("value", readers().record_140);
      return { fields: [field_core, field_role, field_value], value: () => ({ core: field_core.value(), role: field_role.value(), value: field_value.value() }) };
    });
  const heritageDeclarations = recordReader<{ readonly kind: "available"; readonly value: readonly Ids.DefId[] }>("available", read => {
    const field_value = read("value", sequenceReader(readers().identity_def));
    return { fields: [field_value], value: () => ({ kind: "available", value: field_value.value() }) };
  });
  const record_250 = recordReader<Extract<Hir.CheckedInstantiation, { readonly role: "heritage" }>>("CheckedInstantiation", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_116);
      const field_type = read("type", unionReader<Hir.CapturedFact<Ids.TyId>>(() => [readers().record_9, readers().record_10]));
      const field_declarations = read("declarations", unionReader<Hir.CapturedFact<readonly Ids.DefId[]>>(() => [heritageDeclarations, readers().record_10]));
      return { fields: [field_core, field_role, field_type, field_declarations], value: () => ({
        core: field_core.value(), role: field_role.value(), type: field_type.value(), declarations: field_declarations.value() }) };
    });
  const iteratorCall = recordReader<Hir.HirIteratorCall>("HirIteratorCall", read => {
    const member = read("member", readers().record_8);
    const declaration = read("declaration", readers().record_8);
    const signature = read("signature", readers().identity_sig);
    const declaringApplication = read("declaringApplication", unionReader<Ids.TyId | null>(() => [readers().identity_t, readers().scalar_null]));
    return { fields: [member, declaration, signature, declaringApplication], value: () => ({
      member: member.value(), declaration: declaration.value(), signature: signature.value(), declaringApplication: declaringApplication.value(),
    }) };
  });
  const iteratorRead = recordReader<Hir.HirIteratorRead>("HirIteratorRead", read => {
    const declaration = read("declaration", readers().record_8);
    const type = read("type", readers().identity_t);
    return { fields: [declaration, type], value: () => ({ declaration: declaration.value(), type: type.value() }) };
  });
  const iteratorDone = unionReader<Hir.HirIteratorResultArm["done"]>(() => [
    recordReader("absent", () => ({ fields: [], value: () => ({ kind: "absent" }) })),
    recordReader("read", read => {
      const member = read("member", iteratorRead);
      const optional = read("optional", readers().scalar_boolean);
      return { fields: [member, optional], value: () => ({ kind: "read", member: member.value(), optional: optional.value() }) };
    }),
  ]);
  const resultArm = recordReader<Hir.HirIteratorResultArm>("HirIteratorResultArm", read => {
    const type = read("type", readers().identity_t);
    const done = read("done", iteratorDone);
    const mayComplete = read("mayComplete", readers().scalar_boolean);
    const value = read("value", unionReader<Hir.HirIteratorRead | null>(() => [iteratorRead, readers().scalar_null]));
    return { fields: [type, done, mayComplete, value], value: () => ({
      type: type.value(), done: done.value(), mayComplete: mayComplete.value(), value: value.value(),
    }) };
  });
  const iteratorClose = unionReader<Hir.HirIteratorClose>(() => [
    recordReader("none", () => ({ fields: [], value: () => ({ kind: "none" }) })),
    ...(["required", "optional"] satisfies readonly Hir.HirIteratorClose["kind"][]).map(kind =>
      recordReader<Hir.HirIteratorClose>(kind, read => {
        const call = read("call", iteratorCall);
        return { fields: [call], value: () => ({ kind, call: call.value() }) };
      })),
  ]);
  const iteratorExecution = unionReader<Hir.HirIteratorExecution>(() => [
    recordReader("type-only", () => ({ fields: [], value: () => ({ kind: "type-only" }) })),
    recordReader("unavailable", read => {
      const role = read("role", literalReader<"acquire" | "next" | "result" | "close">(["acquire", "next", "result", "close"]));
      return { fields: [role], value: () => ({ kind: "unavailable", role: role.value() }) };
    }),
    recordReader("selected", read => {
      const acquire = read("acquire", iteratorCall);
      const next = read("next", iteratorCall);
      const resultArms = read("resultArms", nonemptySequenceReader(resultArm));
      const close = read("close", iteratorClose);
      return { fields: [acquire, next, resultArms, close], value: () => ({
        kind: "selected", acquire: acquire.value(), next: next.value(), resultArms: resultArms.value(), close: close.value(),
      }) };
    }),
  ]);
  function simpleIterationAtom(kind: "string-code-unit-index" | "untyped-dynamic-iteration"): HirReader<Hir.HirIterationAtom> {
    return recordReader(kind, read => {
      const source = read("source", readers().identity_t);
      return { fields: [source], value: () => ({ kind, source: source.value() }) };
    });
  }
  const iterationAtom = unionReader<Hir.HirIterationAtom>(() => [
    recordReader("synchronous-iterator-protocol", read => {
      const source = read("source", readers().identity_t);
      const execution = read("execution", iteratorExecution);
      return { fields: [source, execution], value: () => ({ kind: "synchronous-iterator-protocol", source: source.value(), execution: execution.value() }) };
    }),
    recordReader("array-like-index", read => {
      const source = read("source", readers().identity_t);
      const indexedElement = read("indexedElement", readers().identity_t);
      return { fields: [source, indexedElement], value: () => ({ kind: "array-like-index", source: source.value(), indexedElement: indexedElement.value() }) };
    }),
    simpleIterationAtom("string-code-unit-index"), simpleIterationAtom("untyped-dynamic-iteration"),
  ]);
  const iterationSelection = recordReader<Hir.HirIteration>("HirIteration", read => {
    const subject = read("subject", readers().identity_n);
    const iterable = read("iterable", readers().identity_t);
    const element = read("element", readers().identity_t);
    const mechanism = read("mechanism", unionReader<Hir.HirIteration["mechanism"]>(() => [
      iterationAtom,
      recordReader("union", fields => {
        const alternatives = fields("alternatives", sequenceReader(iterationAtom));
        return { fields: [alternatives], value: () => ({ kind: "union", alternatives: alternatives.value() }) };
      }),
    ]));
    return { fields: [subject, iterable, element, mechanism], value: () => ({
      subject: subject.value(), iterable: iterable.value(), element: element.value(), mechanism: mechanism.value(),
    }) };
  });
  const record_251 = recordReader<Hir.CheckedIteration>("CheckedIteration", read => {
    const core = read("core", readers().record_84);
    const iteration = read("iteration", unionReader<Hir.CapturedFact<Hir.HirIteration>>(() => [readers().record_252, readers().record_10]));
    return { fields: [core, iteration], value: () => ({ core: core.value(), iteration: iteration.value() }) };
  });
  const record_252 = recordReader<{ readonly kind: "available"; readonly value: Hir.HirIteration }>("available", read => {
    const value = read("value", iterationSelection);
    return { fields: [value], value: () => ({ kind: "available", value: value.value() }) };
  });
  const record_253 = recordReader<Hir.NodeList<Hir.ExpressionWithTypeArguments<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_33));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_254 = recordReader<Hir.HirCoreCarrier & { readonly role: "value"; readonly value: Hir.CheckedValue; readonly resolution: Hir.HirResolution; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_93);
      const field_value = read("value", readers().record_140);
      const field_resolution = read("resolution", readers().resolution);
      return { fields: [field_core, field_role, field_value, field_resolution], value: () => ({ core: field_core.value(), role: field_role.value(), value: field_value.value(), resolution: field_resolution.value() }) };
    });
  const record_255 = recordReader<{ readonly core: Hir.HirCoreCapture; readonly role: "assignment-target"; readonly resolution: Hir.HirResolution; readonly views: Hir.HirCheckerViews; readonly place: Hir.CapturedFact<Hir.HirStoragePlace>; readonly access: "read-write" | "write" }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_114);
      const field_resolution = read("resolution", readers().resolution);
      const field_views = read("views", readers().record_141);
      const field_place = read("place", unionReader<Hir.CapturedFact<Hir.HirStoragePlace>>(() => [readers().record_213, readers().record_10]));
      const field_access = read("access", readers().literal_115);
      return { fields: [field_core, field_role, field_resolution, field_views, field_place, field_access], value: () => ({ core: field_core.value(), role: field_role.value(), resolution: field_resolution.value(), views: field_views.value(), place: field_place.value(), access: field_access.value() }) };
    });
  const record_256 = recordReader<Hir.HirCoreCarrier & { readonly role: "declaration-name"; readonly declaration: Hir.DeclarationTarget; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_102);
      const field_declaration = read("declaration", unionReader<Hir.DeclarationTarget>(() => [readers().record_146, readers().record_201]));
      return { fields: [field_core, field_role, field_declaration], value: () => ({ core: field_core.value(), role: field_role.value(), declaration: field_declaration.value() }) };
    });
  const record_257 = recordReader<Hir.HirCoreCarrier & { readonly role: "property-name"; readonly key: Hir.CapturedFact<Types.MemberKey>; readonly origins: Hir.CapturedFact<readonly Types.MemberOrigin[]>; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_101);
      const field_key = read("key", unionReader<Hir.CapturedFact<Types.MemberKey>>(() => [readers().record_160, readers().record_10]));
      const field_origins = read("origins", unionReader<Hir.CapturedFact<readonly Types.MemberOrigin[]>>(() => [readers().record_161, readers().record_10]));
      return { fields: [field_core, field_role, field_key, field_origins], value: () => ({ core: field_core.value(), role: field_role.value(), key: field_key.value(), origins: field_origins.value() }) };
    });
  const record_258 = recordReader<Hir.HirCoreCarrier & { readonly role: "type-name"; readonly resolution: Hir.HirResolution; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_118);
      const field_resolution = read("resolution", readers().resolution);
      return { fields: [field_core, field_role, field_resolution], value: () => ({ core: field_core.value(), role: field_role.value(), resolution: field_resolution.value() }) };
    });
  const record_259 = recordReader<Hir.HirCoreCarrier & { readonly role: "label"; readonly target: Ids.NodeRef | null; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_119);
      const field_target = read("target", unionReader<Ids.NodeRef | null>(() => [readers().scalar_null, readers().record_6]));
      return { fields: [field_core, field_role, field_target], value: () => ({ core: field_core.value(), role: field_role.value(), target: field_target.value() }) };
    });
  const record_260 = recordReader<Hir.HirCoreCarrier & { readonly role: "private-name"; readonly declaration: Ids.DefId; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_120);
      const field_declaration = read("declaration", readers().identity_def);
      return { fields: [field_core, field_role, field_declaration], value: () => ({ core: field_core.value(), role: field_role.value(), declaration: field_declaration.value() }) };
    });
  const record_261 = recordReader<Hir.HirCoreCarrier & { readonly role: "shorthand-value"; readonly value: Hir.CheckedValue; readonly resolution: Hir.HirResolution; readonly key: Hir.CapturedFact<Types.MemberKey>; }>("CheckedName", read => {
      const field_core = read("core", readers().record_84);
      const field_role = read("role", readers().literal_121);
      const field_value = read("value", readers().record_140);
      const field_resolution = read("resolution", readers().resolution);
      const field_key = read("key", unionReader<Hir.CapturedFact<Types.MemberKey>>(() => [readers().record_160, readers().record_10]));
      return { fields: [field_core, field_role, field_value, field_resolution, field_key], value: () => ({ core: field_core.value(), role: field_role.value(), value: field_value.value(), resolution: field_resolution.value(), key: field_key.value() }) };
    });
  const record_262 = recordReader<Hir.NodeList<Hir.ImportAttribute<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_35));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_263 = recordReader<Hir.CheckedImport>("CheckedImport", read => {
      const field_core = read("core", readers().record_84);
      const field_target = read("target", unionReader<Hir.CapturedFact<Hir.ImportTarget>>(() => [readers().record_205, readers().record_10]));
      const field_bindings = read("bindings", sequenceReader(readers().bindingSource));
      return { fields: [field_core, field_target, field_bindings], value: () => ({ core: field_core.value(), target: field_target.value(), bindings: field_bindings.value() }) };
    });
  const record_265 = recordReader<Hir.NodeList<Hir.TypeElement<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_40));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_266 = recordReader<Hir.NodeList<Hir.JSDocComment<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_41));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_267 = recordReader<Hir.NodeList<Hir.JSDocTag<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_42));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_268 = recordReader<Hir.NodeList<Hir.JsxAttributeLike<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_47));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  const record_269 = recordReader<Hir.NodeList<Hir.JsxChild<Hir.CheckedPhase>>>("NodeList", read => {
      const field_loc = read("loc", readers().record_81);
      const field_nodes = read("nodes", sequenceReader(readers().syntax_50));
      return { fields: [field_loc, field_nodes], value: () => ({ loc: field_loc.value(), nodes: field_nodes.value() }) };
    });
  return { arrayExtent, stringExtent, record_240, record_241, record_242, elementValue, elementTarget, record_243, record_244, record_245, record_246, record_248, record_249, record_250, record_251, record_252, record_253, record_254, record_255, record_256, record_257, record_258, record_259, record_260, record_261, record_262, record_263, record_265, record_266, record_267, record_268, record_269, enumMember, patternVariable };
}
