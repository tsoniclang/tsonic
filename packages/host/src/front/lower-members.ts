import type { BodyId, DefId, NodeId, RawComponentId, RawTypeId, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import type { Member, MemberInventoryEntry, MemberOrigin, TypePublicationStop, TypePublicationWork } from "../ir-types/contract.js";
import { admitTypePublicationStep, compareMemberKeys, encodeSelectorPath } from "../ir-types/index.js";
import type { RawFact, RawMember, RawMemberHeader, RawTypeTable } from "./contract.js";
import { lowerMemberKey, lowerMemberOrigin } from "./bindings.js";
import type { MemberKeyLowering } from "./bindings.js";
import type { LiteralStop } from "./literals.js";

export function lowerMembers(context: MemberKeyLowering, members: readonly RawMember[],
  converted: (type: RawTypeId) => TyId | undefined, component: RawComponentId, work: TypePublicationWork): readonly Member[] | TypePublicationStop | LiteralStop {
  const typeOf = (fact: RawFact<RawTypeId | null>): TyId | null => {
    if (fact.kind !== "available")
      throw new TypeError("front: a member requires its actual captured read/write type association (" + fact.reason + ")");
    if (fact.value === null) return null;
    const result = converted(fact.value);
    if (result === undefined) throw new TypeError("front: a member type dependency must complete before its containing shape");
    return result;
  };
  const lowered: Member[] = [];
  for (const member of members) {
    const header = lowerMemberHeader(context, member, component, work);
    if (!("key" in header)) return header;
    lowered.push({ ...header, read: typeOf(member.read), write: typeOf(member.write) });
  }
  return lowered;
}

export function lowerMemberHeader(context: MemberKeyLowering, member: RawMemberHeader,
  component: RawComponentId, work: TypePublicationWork): MemberInventoryEntry | TypePublicationStop | LiteralStop {
    const { deps } = context;
    const kind = member.readKind === "mapped" ? "property" : member.readKind;
    if (kind !== "property" && kind !== "method" && kind !== "accessor")
      throw new TypeError("front: checked member conversion requires its actual selected member kind");
    const selected = lowerMemberKey(context, member.key);
    if (selected.kind !== "complete") return selected;
    const memberKey = selected.value;
    const origins = new Map<string, MemberOrigin>();
    const readOrigins = new Map<string, MemberOrigin>();
    const writeOrigins = new Map<string, MemberOrigin>();
    for (const origin of member.origins) {
      if (member.readKind === "mapped" && origin.kind !== "mapped")
        throw new TypeError("front: checked member conversion requires its actual selected member kind");
      if (origin.kind !== "declaration" && origin.kind !== "intrinsic" && origin.kind !== "source-member" &&
        (origin.kind !== "mapped" || member.readKind !== "mapped") && (origin.kind !== "spread" || member.readKind !== "property"))
        throw new TypeError("front: checked member conversion requires its actual read/write origin association");
      let keyed: MemberOrigin | null = null;
      if (origin.kind === "mapped" || origin.kind === "spread") {
        const stop = admitTypePublicationStep(work);
        if (stop !== null) return stop;
        const rawKey = origin.key;
        const originKey = rawKey === member.key ? selected : lowerMemberKey(context, rawKey);
        if (originKey.kind !== "complete") return originKey;
        keyed = lowerMemberOrigin(deps, origin, { component, key: originKey.value });
      }
      if ((keyed?.kind === "mapped" || keyed?.kind === "spread") && compareMemberKeys(keyed.key, memberKey) !== 0)
        throw new TypeError("front: a " + keyed.kind + " origin requires its actual selected member key");
      const key = keyed !== null ? encodeKey(encodeSelectorPath([{ kind: "member", origin: keyed }]))
        : origin.kind === "intrinsic" ? encodeKey([origin.kind, origin.symbol])
        : origin.kind === "source-member" ? encodeKey([origin.kind, origin.occurrence.module, origin.occurrence.node])
        : encodeKey([origin.kind, origin.declaration.module, origin.declaration.node]);
      const value = origins.get(key) ?? keyed ?? lowerMemberOrigin(deps, origin);
      origins.set(key, value);
      (origin.access === "read" ? readOrigins : writeOrigins).set(key, value);
    }
    if (origins.size === 0) throw new TypeError("front: a checked member requires its actual captured origins");
    return { key: memberKey, origins: [...origins.values()],
      readOrigins: [...readOrigins.values()], writeOrigins: [...writeOrigins.values()],
      kind, optional: member.optional, readonly: member.readonly };
}

export function spreadPropertyKeys(table: RawTypeTable, read: RawFact<RawTypeId> | undefined, work: TypePublicationWork):
  { readonly keys: readonly string[] } | TypePublicationStop {
  const entered = admitTypePublicationStep(work, 3, 2);
  if (entered !== null) return entered;
  const type = read?.kind === "available" ? table.types[read.value] : undefined;
  const form = type?.form;
  const inventory = form?.kind === "available" && form.value.kind === "structure" ? table.members[form.value.inventory] : undefined;
  if (inventory === undefined || inventory.calls.length !== 0 || inventory.constructs.length !== 0 || inventory.indexes.length !== 0)
    throw new TypeError("front: object spread requires a finite property surface on its checked operand");
  const keys: string[] = [];
  for (let position = 0; position < inventory.members.length; ++position) {
    const stop = admitTypePublicationStep(work, 2, 1);
    if (stop !== null) return stop;
    const property = inventory.members[position];
    if (property === undefined || property.key.kind !== "text" || property.read.kind !== "available" || property.read.value === null
      || property.readKind !== "property" && property.readKind !== "mapped")
      throw new TypeError("front: object spread requires the readable property of its checked operand");
    keys.push(property.key.value);
  }
  return { keys };
}

export function lowerObjectProperties(node: Hir.ObjectLiteralExpression<Hir.SyntaxPhase>, body: BodyId,
  inventory: readonly Member[] | Extract<Hir.CapturedFact<never>, { readonly kind: "unavailable" }>,
  coreOf: (node: NodeId) => Hir.HirCoreCapture, valueOf: (node: Hir.Expression<Hir.SyntaxPhase>) => Hir.Expression<Hir.CheckedPhase>,
  spreadOf: (node: NodeId) => Hir.CheckedPhase["SpreadAssignment"] | TypePublicationStop,
  work: TypePublicationWork, contractOf: (index: number, node: NodeId) => Hir.CapturedFact<readonly MemberOrigin[]> | TypePublicationStop | null,
  definitionOf: (node: NodeId) => DefId,
  methodOf: (node: Hir.MethodDeclaration<Hir.SyntaxPhase>, definition: DefId, contract: Hir.CapturedFact<readonly MemberOrigin[]> | null) =>
    Hir.MethodDeclaration<Hir.CheckedPhase> | TypePublicationStop | LiteralStop):
  Hir.NodeList<Hir.ObjectLiteralElementLike<Hir.CheckedPhase>> | TypePublicationStop | LiteralStop {
  const rejected = "kind" in inventory;
  const stopped = admitTypePublicationStep(work, 1, rejected ? 2 : 3);
  if (stopped !== null) return stopped;
  const selections = rejected ? null : new Map<NodeId | DefId, Member>();
  if (!rejected && selections !== null) for (let position = 0; position < inventory.length; ++position) {
    const read = admitTypePublicationStep(work);
    if (read !== null) return read;
    const member = inventory[position];
    if (member === undefined) throw new TypeError("front: a checked object member cannot be absent");
    const origins = member.origins;
    const method = member.kind === "method";
    for (let index = 0; index < origins.length; index += 1) {
      const slot = admitTypePublicationStep(work);
      if (slot !== null) return slot;
      const origin = origins[index];
      if (origin === undefined) throw new TypeError("front: a checked member origin cannot be absent");
      if (method && origin.kind === "declared") {
        const declaration = origin.declaration;
        const retain = admitTypePublicationStep(work, 1 + declaration.length, 1);
        if (retain !== null) return retain;
        if (selections.has(declaration)) throw new TypeError("front: a method declaration cannot select two checked members");
        selections.set(declaration, member);
      } else if (origin.kind === "source-member" && origin.occurrence.body === body) {
        const retain = admitTypePublicationStep(work, 1, 1);
        if (retain !== null) return retain;
        const id = origin.occurrence.node;
        if (selections.has(id)) throw new TypeError("front: a data-property occurrence cannot select two checked members");
        selections.set(id, member);
      }
    }
  }
  const nodes: Hir.ObjectLiteralElementLike<Hir.CheckedPhase>[] = [];
  const list = node.properties;
  const source = list.nodes;
  for (let index = 0; index < source.length; ++index) {
    const read = admitTypePublicationStep(work, 1, 1);
    if (read !== null) return read;
    const property = source[index];
    if (property === undefined) throw new TypeError("front: an object property cannot be absent");
    if (property.kind === "SpreadAssignment") {
      const tsonic = spreadOf(property.expression.id);
      if ("kind" in tsonic) return tsonic;
      nodes.push({ ...property, expression: valueOf(property.expression), tsonic });
      continue;
    }
    if (property.kind === "MethodDeclaration") {
      const slot = admitTypePublicationStep(work, 2);
      if (slot !== null) return slot;
      const definition = definitionOf(property.id);
      const key = admitTypePublicationStep(work, 1 + definition.length);
      if (key !== null) return key;
      if (!rejected && selections?.get(definition)?.kind !== "method")
        throw new TypeError("front: an object method requires its own declared member, not its contextual signature");
      const contract = contractOf(index, property.id);
      if (contract?.kind === "resource-limit") return contract;
      const method = methodOf(property, definition, contract);
      if (method.kind !== "MethodDeclaration") return method;
      nodes.push(method);
      continue;
    }
    if ((property.kind !== "PropertyAssignment" && property.kind !== "ShorthandPropertyAssignment") || property.name.kind !== "Identifier" ||
      property.modifiers !== null || property.postfixToken !== null || property.type !== null ||
      property.kind === "ShorthandPropertyAssignment" && (property.equalsToken !== null || property.objectAssignmentInitializer !== null))
      throw new TypeError("front: checked object property must be a plain data-property assignment");
    const selected = selections?.get(property.id);
    if (!rejected && selected?.kind !== "property")
      throw new TypeError("front: object data-property requires its actual checked member occurrence");
    const objectMember = contractOf(index, property.id);
    if (objectMember?.kind === "resource-limit") return objectMember;
    let key: Hir.CapturedFact<Member["key"]>;
    let origins: Hir.CapturedFact<Member["origins"]>;
    if (selected?.kind === "property") {
      key = { kind: "available", value: selected.key };
      origins = { kind: "available", value: selected.origins };
    } else {
      const absent: Hir.CapturedFact<never> = { kind: "unavailable", reason: "not-provided", causes: [] };
      key = absent;
      origins = absent;
    }
    if (property.kind === "ShorthandPropertyAssignment") {
      const name = valueOf(property.name);
      if (name.kind !== "Identifier")
        throw new TypeError("front: a shorthand property must read its own identifier");
      nodes.push({ ...property, name, modifiers: null, postfixToken: null, type: null, equalsToken: null, objectAssignmentInitializer: null,
        tsonic: { core: coreOf(property.id), key, origins, ...(objectMember === null ? {} : { objectMember }) } });
      continue;
    }
    nodes.push({ ...property, modifiers: null, postfixToken: null, type: null, initializer: valueOf(property.initializer),
      name: { ...property.name, tsonic: { core: coreOf(property.name.id), role: "property-name", key, origins } },
      tsonic: { core: coreOf(property.id), key, origins, ...(objectMember === null ? {} : { objectMember }) } });
  }
  return { loc: list.loc, nodes };
}
