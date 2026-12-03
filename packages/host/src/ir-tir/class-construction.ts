import type { ItemNodeRef } from "../ids/contract.js";
import { visitCheckedClassInitializers } from "../ir-hir/index.js";
import type { ClassConstructionDecision } from "../ir-infer/contract.js";
import type { BindingVector } from "../ir-types/contract.js";
import type { ClassConstructionOf, ConstructionPlacementRead, VisitConstructionPlacements } from "./contract.js";

export const classConstructionOf: ClassConstructionOf = node => {
  if (node?.kind === "NewExpression") return node.tsonic.classConstruction;
  if (node?.kind === "CallExpression" && "classConstruction" in node.tsonic) return node.tsonic.classConstruction;
  return null;
};

export const visitConstructionPlacements: VisitConstructionPlacements = <Stop extends object>(
  decision: ClassConstructionDecision, enclosing: ItemNodeRef | null, read: ConstructionPlacementRead<Stop>,
) => {
  const start = read.admit(1);
  if (start !== null) return start;
  const { target, execution, derivedFieldInitialization } = decision;
  if ((execution.kind === "base-initialization") !== (enclosing !== null)) return false;
  const fields = (reference: ItemNodeRef, bindings: BindingVector | null, phase: "all-instance-fields" | "unless-derived"): Stop | false | null => {
    const paid = read.admit(1 + reference.owner.length);
    if (paid !== null) return paid;
    const owner = read.nodeOf({ kind: "item", value: reference });
    if ((owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression") || owner.id !== reference.node
      || owner.tsonic.definition !== reference.owner) return false;
    return visitCheckedClassInitializers(owner, phase, read.admit, (member, owner, initializer, root) =>
      read.field(owner, member.id, initializer, root, bindings));
  };
  const inherited = (position: number): Stop | false | null => {
    const paid = read.admit(1);
    if (paid !== null) return paid;
    const layer = target.inherited[position];
    return layer === undefined ? false : fields(layer.heritage.declaration, layer.bindings, "all-instance-fields");
  };
  if (derivedFieldInitialization === "before-base") {
    if (enclosing !== null) {
      const stopped = fields(enclosing, null, "all-instance-fields");
      if (stopped !== null) return stopped;
    }
    for (let position = 0; position < target.inherited.length; position += 1) {
      const stopped = inherited(position);
      if (stopped !== null) return stopped;
    }
  }
  if (target.kind === "implicit") {
    const stopped = fields(target.owner, target.bindings, "all-instance-fields");
    if (stopped !== null) return stopped;
  } else {
    const paid = read.admit(1 + target.owner.owner.length);
    if (paid !== null) return paid;
    const constructor = read.nodeOf({ kind: "item", value: target.owner });
    if (constructor?.kind !== "Constructor" || constructor.id !== target.owner.node || constructor.tsonic.definition !== target.owner.owner
      || constructor.parent === null || constructor.tsonic.parent === null) return false;
    const body = target.endpoint.body;
    const root = constructor.body;
    if (body === null || target.endpoint.role !== "api-body" || body !== constructor.tsonic.body || root?.kind !== "Block") return false;
    const stopped = fields({ owner: constructor.tsonic.parent, node: constructor.parent }, target.bindings, "unless-derived");
    if (stopped !== null) return stopped;
    const activated = read.constructorBody(target.owner.owner, body, root, target.bindings);
    if (activated !== null) return activated;
  }
  if (derivedFieldInitialization === "after-base") {
    for (let position = target.inherited.length - 1; position >= 0; position -= 1) {
      const stopped = inherited(position);
      if (stopped !== null) return stopped;
    }
    if (enclosing !== null) return fields(enclosing, null, "all-instance-fields");
  }
  return null;
};
