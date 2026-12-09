import type { TypeInterner, TypeTerm, Signature, CreateTypeInterner, InternType, ReadType, ReadSignature, ViewTypes, VisitSignatureInstances } from "./contract.js";
import type { TyId, SigId } from "../ids/contract.js";
import { TypeArena, type GraphIdentity } from "./arena.js";
import { signatureIdentifier, typeIdentifier } from "./value.js";
import { fixedTypeTerm, graphReferences, type GraphValue } from "./canonical.js";
import { admitGraphSignature, admitGraphType } from "./publication-read.js";
import { copyType } from "./copy.js";
import { typeTermKey } from "./identity.js";

export function storedType(storage: TypeInterner, type: TyId): TypeTerm {
  if (!Number.isSafeInteger(type) || type < 0 || Object.is(type, -0))
    throw new Error(`ir-types: type reference ${type} is outside this arena.`);
  const value = TypeArena.terms(storage)[type];
  if (value === undefined) throw new Error(`ir-types: type reference ${type} is outside this arena.`);
  return value;
}

export function storedSignature(storage: TypeInterner, signature: SigId): Signature {
  if (!Number.isSafeInteger(signature) || signature < 0 || Object.is(signature, -0))
    throw new Error(`ir-types: signature reference ${signature} is outside this arena.`);
  const value = TypeArena.signatures(storage)[signature];
  if (value === undefined) throw new Error(`ir-types: signature reference ${signature} is outside this arena.`);
  const selected = value;
  if (selected.id !== signature) throw new Error(`ir-types: signature row ${signature} is not a complete Signature with its own ID.`);
  return selected;
}

function publish(storage: TypeInterner, term: TypeTerm): TyId {
  const key = typeTermKey(term);
  const previous = TypeArena.typeKeys(storage).get(key);
  if (previous !== undefined) {
    return previous;
  }
  const selected = typeIdentifier(TypeArena.terms(storage).length);
  TypeArena.terms(storage).push(copyType(term));
  TypeArena.typeKeys(storage).set(key, selected);
  TypeArena.addCandidate(storage, "type:" + key, { kind: "type", identity: selected });
  return selected;
}

export const createTypeInterner: CreateTypeInterner = () => TypeArena.create();

export const visitSignatureInstances: VisitSignatureInstances = (interner, signature, admission, visit) => {
  const setup = admission.retain(4);
  if (setup !== null) return setup;
  const pending: GraphIdentity[] = [{ kind: "signature", identity: signature }];
  const types = new Set<number>();
  const signatures = new Set<number>();
  for (let row = pending.pop(); row !== undefined; row = pending.pop()) {
    const next = admission.work(1);
    if (next !== null) return next;
    const seen = row.kind === "type" ? types : signatures;
    if (seen.has(row.identity)) continue;
    const keep = admission.retain(1);
    if (keep !== null) return keep;
    seen.add(row.identity);
    let graph: GraphValue;
    if (row.kind === "type") {
      const type = typeIdentifier(row.identity);
      const value = storedType(interner, type);
      const fields = admitGraphType(value, admission.work, admission.retain);
      if (fields !== null) return fields;
      if (value.kind === "declared" && value.facet === "instance" && value.extent === null) {
        const named = admission.work(value.definition.length);
        if (named !== null) return named;
        const stop = visit(type, value.definition);
        if (stop !== null) return stop;
      }
      graph = { kind: "type", value };
    } else {
      const value = storedSignature(interner, signatureIdentifier(row.identity));
      const fields = admitGraphSignature(value, admission.work, admission.retain);
      if (fields !== null) return fields;
      graph = { kind: "signature", value };
    }
    const children = graphReferences(graph);
    for (let position = children.length - 1; position >= 0; --position) {
      const child = children[position];
      if (child === undefined) throw new TypeError("An admitted signature graph has dense type references.");
      pending.push(child);
    }
  }
  return null;
};


export const internType: InternType = (interner, term) => {
  if (!fixedTypeTerm(term)) throw new TypeError("ir-types: a nonleaf type requires one paid closed graph admission.");
  return publish(interner, term);
};

export const readType: ReadType = (interner, type) => storedType(interner, type);
export const readSignature: ReadSignature = (interner, signature) => storedSignature(interner, signature);
export const viewTypes: ViewTypes = interner => TypeArena.view(interner);
