import type { TypeInterner, TypeTerm, Signature, CreateTypeInterner, InternType, ReadType, ReadSignature, ViewTypes } from "./contract.js";
import type { TyId, SigId } from "../ids/contract.js";
import { TypeArena } from "./arena.js";
import { typeIdentifier } from "./value.js";
import { fixedTypeTerm } from "./canonical.js";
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


export const internType: InternType = (interner, term) => {
  if (!fixedTypeTerm(term)) throw new TypeError("ir-types: a nonleaf type requires one paid closed graph admission.");
  return publish(interner, term);
};

export const readType: ReadType = (interner, type) => storedType(interner, type);
export const readSignature: ReadSignature = (interner, signature) => storedSignature(interner, signature);
export const viewTypes: ViewTypes = interner => TypeArena.view(interner);
