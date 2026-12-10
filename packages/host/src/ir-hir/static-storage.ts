import type { CheckedClassCallQualifierOf, CheckedClassFieldPlacementOf, CheckedClassMemberTemplateOf, CheckedClassQualifierOf, CheckedClassReceiverOwnerOf, CheckedClassStaticFieldOf, ClassQualifierTerminalOf, VisitCheckedClassInitializers, VisitCheckedClassKeys } from "./contract.js";
import type { CheckedClassQualifierRead, CheckedPhase, CheckedStaticFamilyQualifier, Expression, HirNode } from "./contract.js";
import type { DefId, NodeId, TyId } from "../ids/contract.js";
import type { TypeTerm } from "../ir-types/contract.js";
import { className, ordinaryObjectRepresentation } from "./class-source.js";
import { checkedCallableBodyOf } from "./endpoints.js";
import { checkedDirectBase } from "./storage.js";

export const classQualifierTerminalOf: ClassQualifierTerminalOf = (expression, admit, sequence) => {
  let current = expression;
  for (;;) {
    if (current.kind === "Identifier") return current;
    if (current.kind === "ParenthesizedExpression") {
      if (!admit()) return null;
      current = current.expression;
    } else if (current.kind === "BinaryExpression") {
      if (!admit() || current.operatorToken.kind !== "CommaToken" || !admit()) return null;
      sequence(current);
      current = current.right;
    } else return null;
  }
};

function qualifierSyntax(receiver: Expression<CheckedPhase>, node: NodeId, definition: DefId, expected: NodeId | null,
  read: CheckedClassQualifierRead) {
  let sequenced = false;
  const terminal = classQualifierTerminalOf(receiver, () => read.admit(1, 0), () => { sequenced = true; });
  if (terminal === null || (expected !== null && terminal.id !== expected) || className(terminal, definition, read) !== true) return null;
  return !read.admit(2, 1) ? null : { node, sequenceTerminal: sequenced ? terminal.id : null };
}

function checkedReceiverType(receiver: Expression<CheckedPhase>): TyId | null {
  const phase = receiver.tsonic;
  const value = phase !== null && "value" in phase ? phase.value : phase;
  return value !== null && "views" in value && value.views.read.kind === "available" ? value.views.read.value : null;
}

function classValueDefinition(type: TypeTerm | undefined, family: CheckedStaticFamilyQualifier | null,
  read: CheckedClassQualifierRead): DefId | null {
  if (family === null) return type?.kind === "declared" && type.facet === "value" && type.extent === null
    && type.arguments.length === 0 ? type.definition : null;
  if (type?.kind !== "intersection" || !read.admit(3, 0) || family.typeArgumentCount !== 0) return null;
  const definition = family.variant;
  let found = false;
  for (let index = 0; index < type.members.length; index += 1) {
    if (!read.admit(2, 0)) return null;
    const member = type.members[index];
    if (member === undefined) return null;
    const facet = read.typeOf(member);
    if (facet?.kind !== "declared" || facet.facet !== "value" || facet.extent !== null || facet.arguments.length !== 0) continue;
    if (!read.admit(facet.definition.length + definition.length, 0)) return null;
    if (facet.definition === definition) {
      if (found) return null;
      found = true;
    }
  }
  return found ? definition : null;
}

export const checkedClassQualifierOf: CheckedClassQualifierOf = (receiver, node, receiverType, definition, family, read) => {
  if (family === null) return qualifierSyntax(receiver, node, definition, null, read);
  if (!read.admit(1, 0)) return null;
  const type = checkedReceiverType(receiver);
  if (type !== receiverType) return null;
  const selected = classValueDefinition(read.typeOf(type), family, read);
  if (selected === null || !read.admit(selected.length + definition.length, 0) || selected !== definition) return null;
  return qualifierSyntax(receiver, node, family.valueDeclaration, family.terminal, read);
};

export const checkedClassCallQualifierOf: CheckedClassCallQualifierOf = (occurrence, declaration, read, expectedReceiver) => {
  if (!read.admit(1 + occurrence.body.length, 0)) return null;
  const call = read.nodeOf({ kind: "body", value: occurrence });
  if (call?.kind !== "CallExpression" || call.id !== occurrence.node || call.questionDotToken !== null
    || call.tsonic.application.kind !== "available" || call.tsonic.application.value.kind !== "call") return null;
  const applied = call.tsonic.application.value;
  if (applied.receiver === null || !read.admit(1, 0)) return null;
  let access = call.expression;
  while (access.kind === "ParenthesizedExpression") {
    if (!read.admit(1, 0)) return null;
    access = access.expression;
  }
  if (access.kind !== "PropertyAccessExpression" || access.questionDotToken !== null || access.tsonic.role !== "value"
    || access.tsonic.origins.kind !== "available" || !read.admit(1, 0)) return null;
  const receiver = access.expression;
  const node = receiver.id;
  if (node !== applied.receiver || !read.admit(1 + occurrence.body.length, 0)
    || read.nodeOf({ kind: "body", value: { body: occurrence.body, node } }) !== receiver) return null;
  const receiverType = checkedReceiverType(receiver);
  if (receiverType === null || (expectedReceiver !== null && receiverType !== expectedReceiver) || !read.admit(1, 0)) return null;
  const family = access.tsonic.staticFamilyQualifier;
  const definition = classValueDefinition(read.typeOf(receiverType), family, read);
  if (definition === null || !read.admit(1 + definition.length, 0)) return null;
  const owner = read.itemOf(definition);
  if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== definition) return null;
  let found = false;
  const origins = access.tsonic.origins.value;
  for (let position = 0; position < origins.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    const origin = origins[position];
    if (origin?.kind !== "declared") continue;
    if (!read.admit(declaration.length + origin.declaration.length, 0)) return null;
    if (origin.declaration === declaration) { found = true; break; }
  }
  if (!found || !read.admit(1 + declaration.length, 0)) return null;
  const method = read.itemOf(declaration);
  if (method?.kind !== "MethodDeclaration" || method.tsonic.definition !== declaration || !read.admit(1, 0)) return null;
  const parent = method.tsonic.parent;
  if (parent === null || !read.admit(1 + parent.length, 0)) return null;
  if (family !== null && parent !== definition) return null;
  const declaring = parent === definition ? owner : read.itemOf(parent);
  if (declaring?.kind !== "ClassDeclaration" && declaring?.kind !== "ClassExpression" || declaring.id !== method.parent
    || declaring.tsonic.definition !== parent || declaring.origin.module !== method.origin.module) return null;
  const modifiers = method.modifiers?.nodes;
  let staticMethod = false;
  if (modifiers !== undefined) for (let position = 0; position < modifiers.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    if (modifiers[position]?.kind === "StaticKeyword") { staticMethod = true; break; }
  }
  if (!staticMethod) return null;
  return qualifierSyntax(receiver, node, family?.valueDeclaration ?? definition, family?.terminal ?? null, read);
};

export const checkedClassFieldPlacementOf: CheckedClassFieldPlacementOf = (field, admit) => {
  if (!admit()) return null;
  const provider = field.tsonic.core.provider;
  if (field.flags.includes("Ambient") || provider.kind !== "available" || provider.value !== null) return "nonexecuting";
  const modifiers = field.modifiers?.nodes;
  if (modifiers === undefined) return "instance";
  let placement: "static" | "instance" = "instance";
  for (let position = 0; position < modifiers.length; position += 1) {
    if (!admit()) return null;
    const modifier = modifiers[position];
    if (modifier === undefined) throw new TypeError("ir-hir: a checked field must retain its dense authored modifiers");
    if (modifier.kind === "DeclareKeyword") return "nonexecuting";
    if (modifier.kind === "StaticKeyword") placement = "static";
  }
  return placement;
};

export const visitCheckedClassKeys: VisitCheckedClassKeys = (owner, admit, eligible, visit) => {
  const start = admit(1);
  if (start !== null) return start;
  if (owner.flags.includes("Ambient")) return null;
  const members = owner.members.nodes;
  for (let position = 0; position < members.length; position += 1) {
    const paid = admit(1);
    if (paid !== null) return paid;
    const member = members[position];
    if (member === undefined || member.parent !== owner.id)
      throw new TypeError("ir-hir: computed keys require the actual dense class member inventory");
    if (!eligible(member)) continue;
    if (member.kind !== "PropertyDeclaration" && member.kind !== "MethodDeclaration"
      && member.kind !== "GetAccessor" && member.kind !== "SetAccessor") continue;
    const name = member.name;
    if (name.kind !== "ComputedPropertyName" || !eligible(name)) continue;
    if (member.kind === "PropertyDeclaration") {
      let stopped: ReturnType<typeof admit> = null;
      const placement = checkedClassFieldPlacementOf(member, () => (stopped = admit(1)) === null);
      if (stopped !== null) return stopped;
      if (placement === "nonexecuting") continue;
    } else if (member.body === null) continue;
    if (name.parent !== member.id)
      throw new TypeError("ir-hir: a computed key must belong to its actual executable class member");
    const expression = admit(1);
    if (expression !== null) return expression;
    const root = name.expression;
    if (root.parent !== name.id)
      throw new TypeError("ir-hir: a computed key must retain its actual expression root");
    const found = visit(name, root);
    if (found !== null) return found;
  }
  return null;
};

export const visitCheckedClassInitializers: VisitCheckedClassInitializers = (owner, phase, admit, visit) => {
  const start = admit(1);
  if (start !== null) return start;
  if (phase === "unless-derived") {
    let stopped: ReturnType<typeof admit> = null;
    const base = checkedDirectBase(owner, () => (stopped = admit(1)) === null);
    if (base === "stopped") return stopped;
    if (base === "malformed") return false;
    if (base === "extends") return null;
  }
  const members = owner.members.nodes;
  for (let position = 0; position < members.length; position += 1) {
    const paid = admit(1);
    if (paid !== null) return paid;
    const member = members[position];
    if (member === undefined) return false;
    if (member.kind !== "PropertyDeclaration") continue;
    let stopped: ReturnType<typeof admit> = null;
    const placement = checkedClassFieldPlacementOf(member, () => (stopped = admit(1)) === null);
    if (placement === null) return stopped;
    if (placement !== "instance") continue;
    const fields = admit(1);
    if (fields !== null) return fields;
    const { declaration, initializer, parent } = member.tsonic;
    const root = member.initializer;
    if (initializer === null && root === null) continue;
    if (initializer === null || root === null || declaration.kind !== "definition"
      || parent !== owner.tsonic.definition || member.parent !== owner.id || root.parent !== member.id) return false;
    const result = visit(member, declaration.definition, initializer, root);
    if (result !== null) return result;
  }
  return null;
};

export const checkedClassReceiverOwnerOf: CheckedClassReceiverOwnerOf = (body, lexicalClass, itemOf, admit) => {
  if (!admit(1)) return null;
  const definition = body.owner;
  if (!admit(1 + definition.length)) return null;
  const declaration = itemOf(definition);
  if (declaration === null || declaration.id !== body.root.parent) return false;
  if (declaration.kind === "ArrowFunction") {
    if (!admit(1)) return null;
    if (!("capturesReceiver" in declaration.tsonic) || !declaration.tsonic.capturesReceiver
      || checkedCallableBodyOf(declaration, body) !== declaration.tsonic) return false;
    if (!admit(1 + lexicalClass.length)) return null;
    const owner = itemOf(lexicalClass);
    if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== lexicalClass
      || !ordinaryObjectRepresentation(owner.tsonic.core)) return false;
    return admit(1, 1) ? { role: "bound-closure", owner } : null;
  }
  let member: HirNode = declaration;
  let initializerMember: DefId | undefined;
  if (member.kind === "Parameter") {
    if (!admit(1)) return null;
    const parent = member.tsonic.parent;
    if (member.tsonic.initializer !== body.body || member.initializer !== body.root || parent === null) return false;
    if (!admit(1 + parent.length)) return null;
    const callable = itemOf(parent);
    if (callable === null || callable.id !== member.parent) return false;
    member = callable;
  } else if (member.kind === "VariableDeclaration" && "initializer" in member.tsonic) {
    if (!admit(1)) return null;
    const { initializer, parent, declaration: binding } = member.tsonic;
    if (initializer !== body.body || member.initializer !== body.root || parent === null || binding.kind !== "local") return false;
    if (!admit(1 + parent.length + binding.local.body.length)) return null;
    const callable = itemOf(parent);
    if (callable?.kind !== "Constructor" && callable?.kind !== "MethodDeclaration"
      && callable?.kind !== "GetAccessor" && callable?.kind !== "SetAccessor") return false;
    if (callable.tsonic.definition !== parent || callable.tsonic.body !== binding.local.body) return false;
    initializerMember = parent;
    member = callable;
  }
  if (member.kind !== "Constructor" && member.kind !== "MethodDeclaration" && member.kind !== "GetAccessor"
    && member.kind !== "SetAccessor" && member.kind !== "PropertyDeclaration") return false;
  if (!admit(1)) return null;
  if (member.kind === "PropertyDeclaration") {
    if (declaration !== member || member.tsonic.initializer !== body.body || member.initializer !== body.root) return false;
    const placement = checkedClassFieldPlacementOf(member, () => admit(1));
    if (placement !== "instance") return placement === null ? null : false;
  } else {
    if (declaration === member && (member.tsonic.body !== body.body || member.body !== body.root)) return false;
    const formal = member.parameters.nodes[0];
    if (formal?.name.kind === "Identifier" && formal.name.text === "this") return false;
    const modifiers = member.modifiers?.nodes;
    if (modifiers !== undefined) for (let position = 0; position < modifiers.length; position += 1) {
      if (!admit(1)) return null;
      if (modifiers[position]?.kind === "StaticKeyword") return false;
    }
  }
  const owner = member.tsonic.parent;
  if (owner !== lexicalClass || member.parent === null) return false;
  if (!admit(1 + owner.length)) return null;
  const class_ = itemOf(owner);
  if (class_?.kind !== "ClassDeclaration" && class_?.kind !== "ClassExpression" || class_.id !== member.parent
    || class_.tsonic.definition !== owner || !ordinaryObjectRepresentation(class_.tsonic.core)) return false;
  if (initializerMember !== undefined)
    return admit(2, 1) ? { role: "local-initializer", member: initializerMember, owner: class_ } : null;
  return admit(1, 1) ? { role: "member", owner: class_ } : null;
};

export const checkedClassMemberTemplateOf: CheckedClassMemberTemplateOf = (module, member, body, itemOf, admit) => {
  if (member.kind !== "PropertyDeclaration" && member.kind !== "Constructor" && member.kind !== "MethodDeclaration"
    && member.kind !== "GetAccessor" && member.kind !== "SetAccessor") return false;
  if (!admit(1)) return null;
  const parent = member.tsonic.parent;
  if (parent === null || member.parent === null || body.root.parent !== member.id || member.origin.module !== module.origin.module) return false;
  if (!admit(1 + parent.length)) return null;
  const owner = itemOf(parent);
  if (owner?.kind !== "ClassDeclaration" || owner.id !== member.parent || owner.tsonic.definition !== parent
    || owner.origin.module !== module.origin.module || owner.parent !== module.id || owner.tsonic.parent !== module.tsonic.definition) return false;
  if (member.kind !== "PropertyDeclaration") {
    if (!admit(1 + body.body.length)) return null;
    const callable = checkedCallableBodyOf(member, body);
    return callable !== "wrong-body" && callable !== "not-callable";
  }
  const field = member.tsonic;
  if (field.declaration.kind !== "definition" || field.declaration.definition !== body.owner
    || field.initializer !== body.body || member.initializer !== body.root) return false;
  const placement = checkedClassFieldPlacementOf(member, () => admit(1));
  return placement === null ? null : placement === "instance";
};

export const checkedClassStaticFieldOf: CheckedClassStaticFieldOf = (occurrence, read) => {
  if (!read.admit(1 + occurrence.body.length, 0)) return null;
  const access = read.nodeOf({ kind: "body", value: occurrence });
  if (access?.kind !== "PropertyAccessExpression" || access.id !== occurrence.node || access.questionDotToken !== null) return null;
  if (!read.admit(1, 0)) return null;
  const receiver = access.expression;
  const receiverId = receiver.id;
  if (!read.admit(1 + occurrence.body.length, 0) ||
    read.nodeOf({ kind: "body", value: { body: occurrence.body, node: receiverId } }) !== receiver) return null;
  const payload = receiver.tsonic;
  if (payload === null) return null;
  const value = "value" in payload ? payload.value : payload;
  if (!("views" in value) || value.views.read.kind !== "available") return null;
  const carrier = value.views.read.value;
  if (!read.admit(1, 0)) return null;
  const type = read.typeOf(carrier);
  if (type?.kind !== "declared" || type.facet !== "value" || type.arguments.length !== 0 || type.extent !== null) return null;
  if (!read.admit(1 + type.definition.length, 0)) return null;
  const qualifier = read.itemOf(type.definition);
  if (qualifier?.kind !== "ClassDeclaration" && qualifier?.kind !== "ClassExpression"
    || qualifier.tsonic.definition !== type.definition) return null;
  const phase = access.tsonic;
  if (phase.role !== "value" && phase.role !== "assignment-target"
    || phase.origins.kind !== "available" || phase.origins.value.length !== 1 || !read.admit(1, 0)) return null;
  const origin = phase.origins.value[0];
  if (origin?.kind !== "declared" || !read.admit(1 + origin.declaration.length, 0)) return null;
  const selected = read.itemOf(origin.declaration);
  if (selected?.kind !== "PropertyDeclaration" || selected.tsonic.declaration.kind !== "definition"
    || selected.tsonic.declaration.definition !== origin.declaration || selected.tsonic.parent === null) return null;
  if (!read.admit(1 + selected.tsonic.parent.length, 0)) return null;
  const owner = read.itemOf(selected.tsonic.parent);
  if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || selected.parent !== owner.id
    || owner.tsonic.definition !== selected.tsonic.parent || selected.origin.module !== owner.origin.module
    || owner.flags.includes("Ambient")) return null;
  if (checkedClassFieldPlacementOf(selected, () => read.admit(1, 0)) !== "static") return null;
  const named = className(receiver, type.definition, read);
  if (named === null || !read.admit(1, 3)) return null;
  return { occurrence, receiver: { body: occurrence.body, node: receiverId }, carrier,
    field: { owner: origin.declaration, node: selected.id }, qualifier: named ? "name" : "evaluate" };
};
