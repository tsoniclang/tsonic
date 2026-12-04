import type { DefId } from "../ids/contract.js";
import type { CheckedClassCallQualifierOf, CheckedClassFieldPlacementOf, CheckedClassMemberTemplateOf, CheckedClassReceiverOwnerOf, CheckedClassStaticFieldOf, CheckedClassTestOf, CheckedName, CheckedSourceObjectRead, ClassQualifierTerminalOf, HirNode, HirResolution, VisitCheckedClassInitializers, VisitCheckedClassKeys } from "./contract.js";
import { resolveModuleBindingOn } from "./bindings.js";
import { checkedCallableBodyOf } from "./endpoints.js";
import { checkedDirectBase, excludesRuntimeDeclaration, ordinaryObjectRepresentation } from "./storage.js";

function admittedClassName(node: HirNode, admit: CheckedSourceObjectRead["admit"]): Extract<CheckedName, { readonly role: "value" }> | false | null {
  let current = node;
  while (current.kind === "ParenthesizedExpression") {
    if (!admit(1, 0)) return null;
    current = current.expression;
  }
  if (current.kind !== "Identifier") return false;
  if (!admit(1, 0)) return null;
  const name = current.tsonic;
  return name.role === "value" ? name : false;
}

function resolvesClassName(resolution: HirResolution, definition: DefId,
  read: Pick<CheckedSourceObjectRead, "bindingOf" | "admit">): boolean | null {
  if (resolution.kind === "binding") {
    const reference = resolution.occurrence;
    const resolved = resolveModuleBindingOn(read, reference, (work, records) => read.admit(work, records) ? null : reference);
    if (!("target" in resolved)) return null;
    if (resolved.target.kind !== "available" || resolved.target.value.kind !== "declarations")
      return false;
    resolution = resolved.target.value;
  }
  if (resolution.kind !== "declarations") return false;
  for (let position = 0; position < resolution.definitions.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    if (resolution.definitions[position] === definition) return true;
  }
  return false;
}

function className(node: HirNode, definition: DefId, read: Pick<CheckedSourceObjectRead, "bindingOf" | "admit">): boolean | null {
  const name = admittedClassName(node, read.admit);
  return name === null || name === false ? name : resolvesClassName(name.resolution, definition, read);
}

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

export const checkedClassCallQualifierOf: CheckedClassCallQualifierOf = (occurrence, declaration, read) => {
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
  const phase = receiver.tsonic;
  const value = phase !== null && "value" in phase ? phase.value : phase;
  if (value === null || !("views" in value) || value.views.read.kind !== "available" || !read.admit(1, 0)) return null;
  const type = read.typeOf(value.views.read.value);
  if (type?.kind !== "declared" || type.facet !== "value" || type.extent !== null || type.arguments.length !== 0
    || !read.admit(1 + type.definition.length, 0)) return null;
  const owner = read.itemOf(type.definition);
  if (owner?.kind !== "ClassDeclaration" && owner?.kind !== "ClassExpression" || owner.tsonic.definition !== type.definition) return null;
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
  const declaring = parent === type.definition ? owner : read.itemOf(parent);
  if (declaring?.kind !== "ClassDeclaration" && declaring?.kind !== "ClassExpression" || declaring.id !== method.parent
    || declaring.tsonic.definition !== parent || declaring.origin.module !== method.origin.module) return null;
  const modifiers = method.modifiers?.nodes;
  let staticMethod = false;
  if (modifiers !== undefined) for (let position = 0; position < modifiers.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    if (modifiers[position]?.kind === "StaticKeyword") { staticMethod = true; break; }
  }
  if (!staticMethod) return null;
  let sequenced = false;
  const terminal = classQualifierTerminalOf(receiver, () => read.admit(1, 0), () => { sequenced = true; });
  if (terminal === null || className(terminal, type.definition, read) !== true) return null;
  return !read.admit(2, 1) ? null : { node, sequenceTerminal: sequenced ? terminal.id : null };
};

export const checkedClassTestOf: CheckedClassTestOf = (occurrence, read) => {
  const { body, node } = occurrence;
  if (!read.admit(1 + body.length, 0)) return null;
  const source = read.nodeOf({ kind: "body", value: occurrence });
  if (source?.kind !== "BinaryExpression" || source.id !== node
    || source.operatorToken.kind !== "InstanceOfKeyword" || source.tsonic.role !== "comparison") return null;
  if (!read.admit(2 + 2 * body.length, 0)) return null;
  const { left, right } = source;
  if (read.nodeOf({ kind: "body", value: { body, node: left.id } }) !== left
    || read.nodeOf({ kind: "body", value: { body, node: right.id } }) !== right) return null;
  const qualifier = admittedClassName(right, read.admit);
  if (qualifier === null || qualifier === false || !read.admit(1, 0)) return null;
  const typeView = qualifier.value.views.read;
  if (typeView.kind !== "available") return null;
  const type = read.typeOf(typeView.value);
  if (type?.kind !== "declared" || type.facet !== "value" || type.extent !== null || type.arguments.length !== 0
    || !read.admit(1 + type.definition.length, 0)) return null;
  const owner = read.itemOf(type.definition);
  if (owner?.kind !== "ClassDeclaration" || owner.tsonic.definition !== type.definition
    || !ordinaryObjectRepresentation(owner.tsonic.core) || excludesRuntimeDeclaration(owner, read) !== false
    || resolvesClassName(qualifier.resolution, type.definition, read) !== true) return null;
  return read.admit(4, 2) ? { operand: left.id, qualifier: right.id, target: { owner: type.definition, node: owner.id } } : null;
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

export const checkedClassReceiverOwnerOf: CheckedClassReceiverOwnerOf = (body, itemOf, admit) => {
  if (!admit(1)) return null;
  const definition = body.owner;
  if (!admit(1 + definition.length)) return null;
  const declaration = itemOf(definition);
  if (declaration === null || declaration.id !== body.root.parent) return false;
  let member = declaration;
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
  if (owner === null || member.parent === null) return false;
  if (!admit(1 + owner.length)) return null;
  const class_ = itemOf(owner);
  return (class_?.kind === "ClassDeclaration" || class_?.kind === "ClassExpression") && class_.id === member.parent
    && class_.tsonic.definition === owner && ordinaryObjectRepresentation(class_.tsonic.core) ? class_ : false;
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
