import type { LibraryMember, LibraryModuleModel } from "../libraries/contract.js";
import type { TypeGraphDeps, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep, internTypeGraph, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { DefId, LibraryExportIdentity } from "../ids/contract.js";
import { tyId } from "../ids/index.js";
import type { CheckedOptionalPropertyStorageOf, HirCallableEndpoint } from "../ir-hir/contract.js";
import type { NativePropertySource } from "../decls/contract.js";

export function providerStorageMembers(model: LibraryModuleModel, work: TypePublicationWork):
  ReadonlyMap<string, ReadonlyMap<string, LibraryMember>> | TypePublicationStop {
  const setup = admitTypePublicationStep(work, 1, 1);
  if (setup !== null) return setup;
  const exports = new Map<string, Map<string, LibraryMember>>();
  for (let index = 0; index < model.exports.length; index += 1) {
    const read = admitTypePublicationStep(work);
    if (read !== null) return read;
    const declaration = model.exports[index];
    if (declaration === undefined || declaration.kind !== "class") continue;
    let members: Map<string, LibraryMember> | null = null;
    for (let position = 0; position < declaration.members.length; position += 1) {
      const read = admitTypePublicationStep(work);
      if (read !== null) return read;
      const member = declaration.members[position];
      if (member === undefined || member.kind !== "property" && (member.kind !== "field" || member.static)) continue;
      const retained = admitTypePublicationStep(work, member.id.length + (members === null ? 1 + declaration.id.length : 0),
        members === null ? 3 : 1);
      if (retained !== null) return retained;
      if (members === null) {
        members = new Map();
        exports.set(declaration.id, members);
      }
      members.set(member.id, member);
    }
  }
  return exports;
}

export function nativePropertySource(deps: TypeGraphDeps, optionalPropertyStorageOf: CheckedOptionalPropertyStorageOf, definition: DefId, node: NativePropertySource["node"],
  provider: LibraryExportIdentity | null, writable: boolean, receiver: NativePropertySource["receiver"]): NativePropertySource & { readonly provider: LibraryExportIdentity | null } {
  const property: NativePropertySource & { readonly provider: LibraryExportIdentity | null; getter: HirCallableEndpoint | null; setter: HirCallableEndpoint | null } = {
    node, provider, writable, receiver, getter: null, setter: null,
    endpoint(role, unit) {
      const entered = admitTypePublicationStep(deps.work);
      if (entered !== null) return refuseTypeConstruction(deps.work, entered, node.origin, unit);
      const previous = property[role];
      if (previous !== null) return { kind: "ok", value: previous, diagnostics: [] };
      const writing = role === "setter";
      if (writing && !writable) throw new TypeError("pipeline: a readonly native property has no setter.");
      const paid = admitTypePublicationStep(deps.work, 6 + definition.length, writing ? 10 : 8);
      if (paid !== null) return refuseTypeConstruction(deps.work, paid, node.origin, unit);
      const declared = node.tsonic.declaredType;
      if (declared.kind !== "available" || declared.value === null)
        throw new TypeError("pipeline: a native property needs its actual checked declaration type.");
      let type = declared.value;
      if (node.kind === "PropertySignature" && node.postfixToken?.kind === "QuestionToken") {
        const selected = optionalPropertyStorageOf(node, unit);
        if (selected.kind === "refused") return selected;
        type = selected.value;
      }
      const table = viewTypes(deps.types);
      const typeBase = table.terms.length;
      const built = internTypeGraph(deps, { typeBase, signatureBase: table.signatures.length,
        terms: writing ? [{ kind: "intrinsic", intrinsic: "void" }] : [], signatures: [{
          kind: "call", declaration: definition, owner: { kind: "item", value: { owner: definition, node: node.id } },
          composition: null, typeParameters: [], receiver: null, parameters: writing ? [{ declaration: null,
            kind: "required", type, passing: "by-value", initializer: null, acceptsOmission: false }] : [],
          result: writing ? tyId(typeBase) : type }] });
      if (built.kind !== "complete") return refuseTypeConstruction(deps.work, built, node.origin, unit);
      const signature = built.value.signatures[0];
      if (signature === undefined) throw new TypeError("pipeline: a native property role requires one signature.");
      const endpoint: HirCallableEndpoint = { declaration: definition, role: "api-signature", signature, body: null };
      property[role] = endpoint;
      return { kind: "ok", value: endpoint, diagnostics: [] };
    },
  };
  return property;
}
