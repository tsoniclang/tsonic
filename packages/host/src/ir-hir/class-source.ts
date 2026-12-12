import type { DefId, LocalRef, NodeRef } from "../ids/contract.js";
import type { CheckedCatchClassViewOf, CheckedClassTestOf, CheckedInterfacePropertyAccess, CheckedName, CheckedOrdinaryInstanceField, CheckedPhase, CheckedReferenceClass, CheckedSourceTypeRead, ClassDeclaration, ClassExpression,
  Expression, HirCoreCapture, HirNode, HirResolution, PropertyDeclaration } from "./contract.js";
import { resolveModuleBindingOn } from "./bindings.js";

export function ordinaryObjectRepresentation(core: HirCoreCapture): boolean {
  return core.provider.kind === "available" && core.provider.value === null && core.markers.kind === "available"
    && core.markers.value.struct === null && core.markers.value.field === null && !core.markers.value.jsString;
}

export function excludesRuntimeDeclaration(node: ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase> | PropertyDeclaration<CheckedPhase>,
  admit: CheckedSourceTypeRead["admit"]): boolean | undefined {
  if (!admit(1, 0)) return undefined;
  if (node.flags.includes("Ambient")) return true;
  const modifiers = node.modifiers;
  const members = modifiers?.nodes;
  if (members === undefined) return false;
  for (let position = 0; position < members.length; position += 1) {
    if (!admit(1, 0)) return undefined;
    const modifier = members[position];
    if (modifier === undefined || modifier.parent !== node.id) return true;
    if (modifier.kind === "DeclareKeyword" || node.kind === "PropertyDeclaration"
      && (modifier.kind === "AbstractKeyword" || modifier.kind === "StaticKeyword")) return true;
  }
  return false;
}

export const checkedReferenceClass: CheckedReferenceClass = (owner, admit) =>
  ordinaryObjectRepresentation(owner.tsonic.core) && excludesRuntimeDeclaration(owner, admit) === false;

export const checkedInterfacePropertyAccess: CheckedInterfacePropertyAccess = (owner, property, admit) => {
  if (!admit(8) || property.parent !== owner.id || property.tsonic.parent !== owner.tsonic.definition
    || property.origin.module !== owner.origin.module || !ordinaryObjectRepresentation(owner.tsonic.core)
    || !ordinaryObjectRepresentation(property.tsonic.core)) return null;
  const token = property.postfixToken;
  if (token !== null && token.kind !== "QuestionToken") return null;
  const modifiers = property.modifiers?.nodes;
  if (modifiers !== undefined) for (let position = 0; position < modifiers.length; position += 1) {
    if (!admit(1)) return null;
    const modifier = modifiers[position];
    if (modifier?.parent !== property.id) return null;
    if (modifier.kind === "ReadonlyKeyword") return "readonly";
  }
  return "writable";
};

export const checkedOrdinaryInstanceField: CheckedOrdinaryInstanceField = (owner, field, admit) => {
  if (!admit(5)) return false;
  const expected = owner.tsonic;
  const actual = field.tsonic;
  const expectedModule = owner.origin.module;
  const actualModule = field.origin.module;
  if (!admit(expectedModule.length + actualModule.length) || expectedModule !== actualModule || owner.id !== field.parent
    || expected.definition !== actual.parent || !ordinaryObjectRepresentation(expected.core) || !ordinaryObjectRepresentation(actual.core)) return false;
  return excludesRuntimeDeclaration(owner, admit) === false && excludesRuntimeDeclaration(field, admit) === false;
};

type ClassNameRead = Pick<CheckedSourceTypeRead, "bindingOf" | "admit">;

function admittedClassName(node: HirNode, admit: ClassNameRead["admit"]): Extract<CheckedName, { readonly role: "value" }> | false | null {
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

function resolvesClassName(resolution: HirResolution, definition: DefId, read: ClassNameRead): boolean | null {
  if (resolution.kind === "binding") {
    const reference = resolution.occurrence;
    const resolved = resolveModuleBindingOn(read, reference, "value", (work, records) => read.admit(work, records) ? null : reference);
    if (!("target" in resolved)) return null;
    if (resolved.target.kind !== "available" || resolved.target.value.kind !== "declarations") return false;
    resolution = resolved.target.value;
  }
  if (resolution.kind !== "declarations") return false;
  for (let position = 0; position < resolution.definitions.length; position += 1) {
    if (!read.admit(1, 0)) return null;
    if (resolution.definitions[position] === definition) return true;
  }
  return false;
}

export function className(node: HirNode, definition: DefId, read: ClassNameRead): boolean | null {
  const name = admittedClassName(node, read.admit);
  return name === null || name === false ? name : resolvesClassName(name.resolution, definition, read);
}

function withClassTest<Value extends object>(occurrence: NodeRef, read: CheckedSourceTypeRead,
  accept: (left: Expression<CheckedPhase>, right: Expression<CheckedPhase>, owner: ClassDeclaration<CheckedPhase>) => Value | null | false,
): Value | null | false {
  const { body, node } = occurrence;
  if (!read.admit(1 + body.length, 0)) return false;
  const source = read.nodeOf({ kind: "body", value: occurrence });
  if (source?.kind !== "BinaryExpression" || source.id !== node
    || source.operatorToken.kind !== "InstanceOfKeyword" || source.tsonic.role !== "comparison") return null;
  if (!read.admit(2 + 2 * body.length, 0)) return false;
  const { left, right } = source;
  if (read.nodeOf({ kind: "body", value: { body, node: left.id } }) !== left
    || read.nodeOf({ kind: "body", value: { body, node: right.id } }) !== right) return null;
  const qualifier = admittedClassName(right, read.admit);
  if (qualifier === null) return false;
  if (qualifier === false) return null;
  if (!read.admit(1, 0)) return false;
  const typeView = qualifier.value.views.read;
  if (typeView.kind !== "available") return null;
  const type = read.typeOf(typeView.value);
  if (type?.kind !== "declared" || type.facet !== "value" || type.extent !== null || type.arguments.length !== 0) return null;
  if (!read.admit(1 + type.definition.length, 0)) return false;
  const owner = read.itemOf(type.definition);
  if (owner?.kind !== "ClassDeclaration" || owner.tsonic.definition !== type.definition
    || !ordinaryObjectRepresentation(owner.tsonic.core)) return null;
  const excluded = excludesRuntimeDeclaration(owner, read.admit);
  if (excluded === undefined) return false;
  if (excluded) return null;
  const matched = resolvesClassName(qualifier.resolution, type.definition, read);
  return matched === null ? false : matched ? accept(left, right, owner) : null;
}

export const checkedClassTestOf: CheckedClassTestOf = (occurrence, read) => {
  const test = withClassTest(occurrence, read, (left, right, owner) => read.admit(4, 2)
    ? { operand: left.id, qualifier: right.id, target: { owner: owner.tsonic.definition, node: owner.id } } : false);
  return test === false ? null : test;
};

function checkedLocal(node: Expression<CheckedPhase>, read: CheckedSourceTypeRead): LocalRef | null | false {
  const name = admittedClassName(node, read.admit);
  return name === null ? false : name !== false && name.resolution.kind === "local" ? name.resolution.local : null;
}

export const checkedCatchClassViewOf: CheckedCatchClassViewOf = (body, node, read) => {
  if (node.kind !== "Identifier" || !read.admit(1 + body.body.length, 0)
    || read.nodeOf({ kind: "body", value: { body: body.body, node: node.id } }) !== node) return null;
  const name = node.tsonic;
  if (name.role !== "value" || name.resolution.kind !== "local") return null;
  const local = name.resolution.local;
  if (local.body !== body.body || !read.admit(2, 0)) return null;
  const binding = body.locals[local.local];
  const checked = name.value.views.read;
  if (binding?.id !== local.local || binding.role !== "catch" || binding.checkerSlot.kind !== "available"
    || binding.declaration.kind !== "item" || checked.kind !== "available" || !read.admit(2, 0)) return null;
  const storage = binding.checkerSlot.value;
  const result = checked.value;
  const sourceType = read.typeOf(storage);
  const instance = read.typeOf(result);
  if (sourceType?.kind !== "intrinsic" || sourceType.intrinsic !== "unknown"
    || instance?.kind !== "declared" || instance.facet !== "instance" || instance.extent !== null || instance.arguments.length !== 0
    || !read.admit(2 + binding.declaration.value.owner.length, 0)) return null;
  const declaration = read.nodeOf(binding.declaration);
  if (declaration?.kind !== "VariableDeclaration" || !("declaration" in declaration.tsonic)
    || declaration.tsonic.declaration.kind !== "local" || declaration.tsonic.declaration.local.body !== local.body
    || declaration.tsonic.declaration.local.local !== local.local || declaration.parent === null
    || !read.admit(1 + body.body.length, 0)) return null;
  const caught = read.nodeOf({ kind: "body", value: { body: body.body, node: declaration.parent } });
  if (caught?.kind !== "CatchClause" || caught.variableDeclaration !== declaration) return null;
  let child: HirNode = node;
  for (;;) {
    if (!read.admit(1 + body.body.length, 0)) return null;
    const parentId = child.parent;
    if (parentId === null || parentId >= child.id) return null;
    const parent = read.nodeOf({ kind: "body", value: { body: body.body, node: parentId } });
    if (parent === null || parent.id !== parentId) return null;
    if (parent === caught) return null;
    if (parent.kind === "IfStatement" && parent.thenStatement === child) {
      let condition = parent.expression;
      while (condition.kind === "ParenthesizedExpression") {
        if (!read.admit(1, 0)) return null;
        condition = condition.expression;
      }
      if (!read.admit(2, 1)) return null;
      const predicate = { body: body.body, node: condition.id };
      const view = withClassTest(predicate, read, (left, _right, owner) => {
        const subject = checkedLocal(left, read);
        if (subject === false) return false;
        if (subject?.body !== local.body || subject.local !== local.local || instance.definition !== owner.tsonic.definition) return null;
        if (!read.admit(7, 3)) return false;
        return { occurrence: { body: body.body, node: node.id }, storage, result, predicate,
          target: { owner: owner.tsonic.definition, node: owner.id }, local };
      });
      if (view === false) return null;
      if (view !== null) return view;
    }
    child = parent;
  }
};
