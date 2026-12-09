import type { Result, UnitRequest } from "../diag/contract.js";
import type { DefId, Origin, RawTypeId, SigId, TyId } from "../ids/contract.js";
import type { DeclaredMemberArms, IndexInventoryEntry, MemberDescriptionInventory, MemberDescriptionRecipe, MemberInventoryEntry, MemberKey, MemberOrigin } from "../ir-types/contract.js";
import { admitTypePublicationStep, compareAdmittedMemberKeys, compareIndexSignatures, compareMemberKeys, refuseTypeConstruction } from "../ir-types/index.js";
import { sameSource, sourceOccurrence } from "./bindings.js";
import type { RawFact, RawMember, RawMemberTable, RawNodeRef } from "./contract.js";
import { lowerMemberHeader } from "./lower-members.js";
import { convertRawType, originalCallableSignature, signatureOf } from "./type-conversion.js";
import type { ConversionStop, TypeConversion } from "./type-conversion.js";

interface SelectedMember {
  readonly header: MemberInventoryEntry;
  readonly source: RawMember;
}

function done<Value>(value: Value): Result<Value> {
  return { kind: "ok", value, diagnostics: [] };
}

export function memberDescriptionRecipe(conversion: TypeConversion, original: RawMemberTable, origin: Origin,
  classValue: RawNodeRef | null): MemberDescriptionRecipe {
  const { deps, typeWork } = conversion;
  const refusal = (unit: UnitRequest, stop: ConversionStop): Result<never> =>
    stop.kind === "literal-limit" ? { kind: "refused", diagnostics: [stop.diagnostic] }
      : refuseTypeConstruction(typeWork, stop, origin, unit);
  let members: readonly SelectedMember[] | undefined;
  let inventory: MemberDescriptionInventory | undefined;
  const admit = (unit: UnitRequest, count = 1): Result<never> | null => {
    const stop = admitTypePublicationStep(typeWork, count);
    return stop === null ? null : refusal(unit, stop);
  };
  const headerRows = (unit: UnitRequest): Result<readonly SelectedMember[]> => {
    const previous = admit(unit, 0);
    if (previous !== null) return previous;
    if (members !== undefined) return done(members);
    const setup = admit(unit);
    if (setup !== null) return setup;
    const selected: SelectedMember[] = [];
    for (let position = 0; position < original.members.length; ++position) {
      const stop = admit(unit);
      if (stop !== null) return stop;
      const source = original.members[position];
      if (source === undefined) throw new TypeError("front: a member description must retain each actual member");
      if (source.readKind === "class-prototype") {
        const prototype = source.origins[0];
        if (classValue === null || source.origins.length !== 1 || prototype?.kind !== "class-prototype"
          || prototype.facet !== "value" || !sameSource(prototype.declaration, classValue))
          throw new TypeError("front: a synthetic prototype must retain its actual native class value owner");
        continue;
      }
      const header = lowerMemberHeader(conversion, source, original.component, typeWork);
      if (!("key" in header)) return refusal(unit, header);
      selected.push({ source, header });
    }
    selected.sort((first, second) => compareMemberKeys(first.header.key, second.header.key));
    members = selected;
    return done(members);
  };
  const typeOf = (unit: UnitRequest, identity: RawTypeId): Result<TyId> => {
    const value = convertRawType(conversion, identity);
    if (value.kind === "unavailable") throw new TypeError("front: an opened member operand must retain its checked type");
    return value.kind === "complete" ? done(value.value.type) : refusal(unit, value);
  };
  const inventoryOf = (unit: UnitRequest): Result<MemberDescriptionInventory> => {
    const rows = headerRows(unit);
    if (rows.kind !== "ok") return rows;
    if (inventory !== undefined) return done(inventory);
    const setup = admit(unit);
    if (setup !== null) return setup;
    const indexes: IndexInventoryEntry[] = [];
    for (let position = 0; position < original.indexes.length; ++position) {
      const stop = admit(unit);
      if (stop !== null) return stop;
      const index = original.indexes[position];
      if (index === undefined) throw new TypeError("front: a member description must retain each index");
      const origin = sourceOccurrence(deps, index.origin);
      if (origin?.kind !== "IndexSignature") throw new TypeError("front: an index must retain its own declaration");
      const key = typeOf(unit, index.key);
      if (key.kind !== "ok") return key;
      indexes.push({ origin: origin.occurrence, key: key.value, readonly: index.readonly });
    }
    const calls = new Set<SigId>();
    for (let position = 0; position < original.calls.length; ++position) {
      const stop = admit(unit);
      if (stop !== null) return stop;
      const identity = original.calls[position];
      if (identity === undefined) throw new TypeError("front: a member description must retain each call endpoint");
      const signature = signatureOf(conversion, identity);
      if (signature.kind !== "complete") return refusal(unit, signature);
      calls.add(signature.value);
    }
    const constructs = new Map<SigId, MemberDescriptionInventory["constructs"][number]>();
    for (let position = 0; position < original.constructs.length; ++position) {
      const stop = admit(unit);
      if (stop !== null) return stop;
      const identity = original.constructs[position];
      if (identity === undefined) throw new TypeError("front: a member description must retain each construct offer");
      const offered = conversion.raw.types.signatures[identity];
      if (offered?.kind !== "construct" || offered.id !== identity)
        throw new TypeError("front: a construct offer must retain its actual raw signature");
      let authored: SigId | null = null;
      const declaration = offered.declaration;
      if (declaration !== null) {
        const source = originalCallableSignature(conversion, offered, declaration);
        if (source.kind !== "complete") return refusal(unit, source);
        const originalSignature = signatureOf(conversion, source.value.id);
        if (originalSignature.kind !== "complete") return refusal(unit, originalSignature);
        authored = originalSignature.value;
      }
      const signature = signatureOf(conversion, identity);
      if (signature.kind !== "complete") return refusal(unit, signature);
      const previous = constructs.get(signature.value);
      if (previous !== undefined) {
        if (previous.authored !== authored)
          throw new TypeError("front: a construct offer cannot retain competing original signatures");
        continue;
      }
      const retain = admitTypePublicationStep(typeWork, 1, 1);
      if (retain !== null) return refusal(unit, retain);
      constructs.set(signature.value, { signature: signature.value, authored });
    }
    inventory = { members: rows.value.map(row => row.header), indexes: indexes.sort(compareIndexSignatures),
      calls: [...calls].sort((first, second) => first - second),
      constructs: [...constructs.values()].sort((first, second) => first.signature - second.signature) };
    return done(inventory);
  };
  const selectRow = (unit: UnitRequest, selector: number | DeclaredMemberArms | MemberKey,
    access?: DeclaredMemberArms["access"]): Result<SelectedMember | null> => {
    const rows = headerRows(unit);
    if (rows.kind !== "ok") return rows;
    let row: SelectedMember | undefined;
    if (typeof selector === "number") {
      const stop = admit(unit);
      if (stop !== null) return stop;
      row = rows.value[selector];
      if (!Number.isSafeInteger(selector) || Object.is(selector, -0) || row === undefined)
        throw new TypeError("front: a selected member must name an actual inventory position");
    } else {
      if (access !== undefined && ("kind" in selector || selector.access !== access))
        throw new TypeError("front: a declared member selector requires its exact requested access arms");
      const matches = (origins: readonly MemberOrigin[], declaration: DefId): Result<boolean> => {
        for (let position = 0; position < origins.length; position += 1) {
          const stop = admit(unit);
          if (stop !== null) return stop;
          const origin = origins[position];
          if (origin?.kind === "declared" && origin.declaration === declaration) return done(true);
        }
        return done(false);
      };
      for (let position = 0; position < rows.value.length; position += 1) {
        const stop = admit(unit);
        if (stop !== null) return stop;
        const candidate = rows.value[position];
        if (candidate === undefined) throw new TypeError("front: each neutral header position must be present");
        if ("kind" in selector) {
          let cut: ConversionStop | null = null;
          const order = compareAdmittedMemberKeys(candidate.header.key, selector,
            work => (cut = admitTypePublicationStep(typeWork, work)) === null);
          if (cut !== null) return refusal(unit, cut);
          if (order === 0) return done(candidate);
          if (order !== null && order > 0) break;
          continue;
        }
        if (selector.access !== "write") {
          const read = matches(candidate.header.readOrigins, selector.read);
          if (read.kind === "refused") return read;
          if (!read.value) continue;
        }
        if (selector.access !== "read") {
          const write = matches(candidate.header.writeOrigins, selector.write);
          if (write.kind === "refused") return write;
          if (!write.value) continue;
        }
        if (row !== undefined)
          throw new TypeError("front: a declared member selector requires one actual neutral header");
        row = candidate;
      }
    }
    return done(row ?? null);
  };
  const header: MemberDescriptionRecipe["header"] = (unit, selector) => {
    const row = selectRow(unit, selector);
    return row.kind === "ok" ? done(row.value?.header ?? null) : row;
  };
  const member: MemberDescriptionRecipe["member"] = (unit, selector, access) => {
    if (access !== "read" && access !== "write" && access !== "read-write")
      throw new TypeError("front: a selected member requires its exact requested access");
    const row = selectRow(unit, selector, access);
    if (row.kind !== "ok") return row;
    const selected = row.value;
    if (selected === null) throw new TypeError("front: a declared member selector requires its original neutral header and roles");
    const role = (read: () => RawFact<RawTypeId | null>): Result<TyId | null> => {
      const stop = admit(unit);
      if (stop !== null) return stop;
      const fact = read();
      if (fact.kind !== "available") throw new TypeError("front: an opened member must retain its actual selected type");
      return fact.value === null ? done(null) : typeOf(unit, fact.value);
    };
    if (access === "write") {
      const write = role(() => selected.source.write);
      return write.kind === "ok" ? done({ access, write: write.value }) : write;
    }
    const read = role(() => selected.source.read);
    if (read.kind !== "ok") return read;
    if (access === "read") return done({ access, read: read.value });
    const write = role(() => selected.source.write);
    return write.kind === "ok" ? done({ access, read: read.value, write: write.value }) : write;
  };
  const declaresMethod: MemberDescriptionRecipe["declaresMethod"] = (unit, declaration, optional) => {
    const first = admit(unit, 2);
    if (first !== null) return first;
    const { owner, node } = declaration;
    const rows = original.members;
    let matched = false;
    for (let position = 0; position < rows.length; ++position) {
      const paid = admit(unit, 3);
      if (paid !== null) return paid;
      const candidate = rows[position];
      if (candidate === undefined) throw new TypeError("front: each native member description row must be present");
      if (candidate.readKind !== "method" || candidate.optional !== optional) continue;
      const origins = candidate.origins;
      for (let index = 0; index < origins.length; ++index) {
        const reached = admit(unit, 3);
        if (reached !== null) return reached;
        const source = origins[index];
        if (source === undefined) throw new TypeError("front: each native member origin must be present");
        if (source.kind !== "declaration" || source.access !== "read") continue;
        const reference = source.declaration;
        if (reference.node !== node) continue;
        const identity = admit(unit, 1 + reference.module.length + owner.length);
        if (identity !== null) return identity;
        const definition = deps.definitionOf(reference);
        const compared = admit(unit, definition.length);
        if (compared !== null) return compared;
        if (definition !== owner) continue;
        if (matched) return done(false);
        matched = true;
        break;
      }
    }
    return done(matched);
  };
  return { origin, inventory: inventoryOf, header, member, declaresMethod };
}
