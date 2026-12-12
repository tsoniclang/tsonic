import type { ArrayLiteralExpression, BindingElement, BindingName, BindingPattern, CheckedContextualTupleAssertionOf, CheckedPhase, Expression, IndexSyntaxTree, ParenthesizedExpression,
  OrdinarySyntaxPhase, Phase, SyntaxNode, UnparenthesizedExpression, VisitCheckedInferredTupleProducts, WalkCheckedModuleExecution, WalkSyntaxTree } from "./contract.js";
import type { NodeId } from "../ids/contract.js";
import type { CheckedResultLiteralOf, CheckedUnsafeScopeOf, HirNode } from "./contract.js";
import { syntaxChildEdges } from "./children.js";

export const unparenthesizedExpression: UnparenthesizedExpression = expression => {
  while (expression.kind === "ParenthesizedExpression") expression = expression.expression;
  return expression;
};

export const checkedUnsafeScopeOf: CheckedUnsafeScopeOf = (body, operation, nodeOf, admit) => {
  let child: HirNode = operation;
  while (child !== body.root) {
    if (!admit(1, 0)) return null;
    const parent = child.parent;
    if (parent === null || !admit(2, 2)) return null;
    const owner = nodeOf({ kind: "body", value: { body: body.body, node: parent } });
    if (owner === null || owner.id !== parent || owner.id >= child.id) return null;
    if (owner.kind === "CallExpression") {
      if (!admit(1, 0)) return null;
      const marker = owner.tsonic.core.safety;
      if (marker.kind === "available" && marker.value?.family === "unsafe-context" && marker.value.operation === "expression"
        && marker.value.expression.kind === "body" && marker.value.expression.value.body === body.body
        && marker.value.expression.value.node === child.id)
        return admit(1, 1) ? { body: body.body, node: owner.id } : null;
    } else if (owner.kind === "Block") {
      if (!admit(1, 0)) return null;
      const first = owner.statements.nodes[0];
      if (first !== undefined && first !== child && first.kind === "ExpressionStatement" && first.parent === owner.id) {
        if (!admit(1, 0)) return null;
        const marker = first.expression;
        if (marker.kind === "CallExpression" && marker.parent === first.id) {
          if (!admit(1, 0)) return null;
          const receipt = marker.tsonic.core.safety;
          if (receipt.kind === "available" && receipt.value?.family === "unsafe-context"
            && receipt.value.operation === "remaining-block" && receipt.value.firstDirectStatement)
            return admit(1, 1) ? { body: body.body, node: marker.id } : null;
        }
      }
    }
    child = owner;
  }
  return null;
};

export const checkedResultLiteralOf: CheckedResultLiteralOf = (expression, role, admit) => {
  let operand = expression;
  let sign: Extract<typeof expression, { readonly kind: "PrefixUnaryExpression" }> | null = null;
  let parent: NodeId | null = null;
  for (;;) {
    const stopped = admit();
    if (stopped !== null) return { kind: "resource-stop", stop: stopped };
    if (parent !== null && operand.parent !== parent) return { kind: "complete", value: null, site: null };
    parent = operand.id;
    if (operand.kind === "ParenthesizedExpression") operand = operand.expression;
    else if ((role === "value-result" || role === "assertion-value" && sign === null)
      && operand.kind === "BinaryExpression" && operand.tsonic.role === "sequence"
      && operand.operatorToken.kind === "CommaToken") operand = operand.right;
    else if (role !== "value-result" && sign === null && operand.kind === "PrefixUnaryExpression" && operand.tsonic.role === "value"
      && (operand.operator === "PlusToken" || operand.operator === "MinusToken")) {
      sign = operand;
      operand = operand.operand;
    } else if (operand.kind === "NumericLiteral" && operand.tsonic.role === "value" && (role !== "signed-token" || sign !== null)) {
      return { kind: "complete", value: operand, site: sign ?? operand };
    } else if (operand.kind === "BigIntLiteral" && operand.tsonic.role === "value"
      && (role === "signed-token" && sign?.operator === "MinusToken"
        || role === "assertion-value" && (sign === null || sign.operator === "MinusToken"))) {
      return { kind: "complete", value: operand, site: sign ?? operand };
    } else return { kind: "complete", value: null, site: null };
  }
};

function noContextualTupleProduct(): { readonly kind: "complete"; readonly value: null } {
  return { kind: "complete", value: null };
}

export const checkedContextualTupleAssertionOf: CheckedContextualTupleAssertionOf = (node, isTuple, admit) => {
  const reached = admit();
  if (reached !== null) return { kind: "resource-stop", stop: reached };
  const { read, contextual } = node.tsonic.views;
  const target = node.type.tsonic.type;
  if (read.kind !== "available" || target.kind !== "available" || target.value !== read.value
    || contextual.kind !== "available" || contextual.value === null || contextual.value === read.value)
    return noContextualTupleProduct();
  let source: typeof node | ParenthesizedExpression<CheckedPhase> = node;
  let operand: Expression<CheckedPhase>;
  for (;;) {
    const step = admit();
    if (step !== null) return { kind: "resource-stop", stop: step };
    const parent = source.id;
    operand = source.expression;
    if (operand.parent !== parent) return noContextualTupleProduct();
    const views = operand.kind === "ParenthesizedExpression" ? operand.tsonic.views
      : operand.kind === "ArrayLiteralExpression" && operand.tsonic.role === "value" ? operand.tsonic.value.views : null;
    if (views?.read.kind !== "available" || views.read.value !== read.value
      || views.contextual.kind !== "available" || views.contextual.value !== contextual.value) return noContextualTupleProduct();
    if (operand.kind !== "ParenthesizedExpression") break;
    source = operand;
  }
  for (const type of [read.value, contextual.value]) {
    const step = admit();
    if (step !== null) return { kind: "resource-stop", stop: step };
    if (!isTuple(type)) return noContextualTupleProduct();
  }
  return { kind: "complete", value: { product: contextual.value, literal: operand.id } };
};

interface PendingTupleSlots {
  readonly literal: ArrayLiteralExpression<CheckedPhase>;
  readonly pattern: BindingPattern<CheckedPhase>;
  readonly operands: readonly Expression<CheckedPhase>[];
  readonly elements: BindingPattern<CheckedPhase>["elements"]["nodes"];
  readonly outer: PendingTupleSlots | null;
  index: number;
}

export const visitCheckedInferredTupleProducts: VisitCheckedInferredTupleProducts = (declaration, admit, visit) => {
  const name = declaration.name;
  if (name.kind !== "ArrayBindingPattern" || name.parent !== declaration.id || declaration.type !== null) return null;
  const start = admit(1, 0);
  if (start !== null) return start;
  let expression = declaration.initializer;
  let parent = declaration.id;
  let pattern: BindingName<CheckedPhase> = name;
  let pending: PendingTupleSlots | null = null;
  for (;;) {
    if (expression !== null) {
      const reached = admit(1, 0);
      if (reached !== null) return reached;
    }
    while (expression !== null) {
      if (expression.parent !== parent) break;
      if (expression.kind === "AsExpression" || expression.kind === "TypeAssertionExpression") {
        const type = expression.type;
        if (type.kind !== "TypeReference" || type.parent !== expression.id) break;
        const name = type.typeName;
        if (name.kind !== "Identifier" || name.parent !== type.id || name.text !== "const"
          || type.typeArguments !== null || type.tsonic.referencedDefinitions.length !== 0) break;
      } else if (expression.kind !== "ParenthesizedExpression") {
        if (expression.kind !== "ArrayLiteralExpression" || expression.tsonic.role !== "value") break;
        const { read, contextual } = expression.tsonic.value.views;
        if (read.kind === "available" && contextual.kind === "available" && contextual.value !== null && contextual.value !== read.value) {
          const stopped = visit(expression);
          if (stopped !== null) return stopped;
        }
        if (pattern.kind !== "ArrayBindingPattern") break;
        const admitted = admit(1, 1);
        if (admitted !== null) return admitted;
        pending = { literal: expression, pattern, operands: expression.elements.nodes, elements: pattern.elements.nodes, outer: pending, index: 0 };
        break;
      }
      parent = expression.id;
      const reached = admit(1, 0);
      if (reached !== null) return reached;
      expression = expression.expression;
    }
    expression = null;
    while (pending !== null) {
      if (pending.index >= pending.elements.length || pending.index >= pending.operands.length) {
        pending = pending.outer;
        continue;
      }
      const reached = admit(1, 0);
      if (reached !== null) return reached;
      const index: number = pending.index++;
      const element: BindingElement<CheckedPhase> | undefined = pending.elements[index];
      if (element?.kind !== "BindingElement" || element.parent !== pending.pattern.id || element.dotDotDotToken !== null
        || element.propertyName !== null || element.initializer !== null) continue;
      const target: BindingName<CheckedPhase> | null = element.name;
      if ((target?.kind !== "ArrayBindingPattern" && target?.kind !== "Identifier") || target.parent !== element.id) continue;
      const stopped = admit(1, 0);
      if (stopped !== null) return stopped;
      expression = pending.operands[index] ?? null;
      parent = pending.literal.id;
      pattern = target;
      break;
    }
    if (pending === null) return null;
  }
};

type PendingNode<PhaseType extends Phase> = (
  | { readonly kind: "enter"; readonly node: SyntaxNode<PhaseType>; readonly path: HirDataPath }
  | { readonly kind: "leave"; readonly node: SyntaxNode<PhaseType> }
) & { readonly next: PendingNode<PhaseType> | null };

function hirChildPath(parent: HirDataPath, fields: readonly (string | number)[]): HirDataPath {
  let path = parent;
  for (const field of fields) path = { parent: path, field };
  return path;
}

function walkSelectedTree<PhaseType extends OrdinarySyntaxPhase<PhaseType>>(
  root: SyntaxNode<PhaseType>,
  stopBefore: readonly NodeId[],
  children: (node: SyntaxNode<PhaseType>) => ReturnType<typeof syntaxChildEdges<PhaseType>>,
): readonly SyntaxNode<PhaseType>[] {
  const stopped = new Set(stopBefore);
  const seen = new Set<SyntaxNode<PhaseType>>();
  const active = new Set<SyntaxNode<PhaseType>>();
  const result: SyntaxNode<PhaseType>[] = [];
  let pending: PendingNode<PhaseType> | null = { kind: "enter", node: root, path: { parent: null, field: "root" }, next: null };
  while (pending !== null) {
    const frame: PendingNode<PhaseType> = pending;
    pending = pending.next;
    const current = frame.node;
    if (frame.kind === "leave") { active.delete(current); continue; }
    if (active.has(current)) throw new TypeError(`Syntax child cycle at ${hirDataPathText(frame.path)}`);
    if (stopped.has(current.id) || seen.has(current)) continue;
    seen.add(current);
    active.add(current);
    result.push(current);
    pending = children(current).reduceRight<PendingNode<PhaseType> | null>(
      (next, child) => ({ kind: "enter", node: child.node, path: hirChildPath(frame.path, child.fields), next }),
      { kind: "leave", node: current, next: pending },
    );
  }
  return (result);
}

export const walkSyntaxTree: WalkSyntaxTree = (root, stopBefore) => walkSelectedTree(root, stopBefore, syntaxChildEdges);

export const walkCheckedModuleExecution: WalkCheckedModuleExecution = (root, stopBefore, classKeys) =>
  walkSelectedTree<CheckedPhase>(root, stopBefore, node => {
    const children = syntaxChildEdges(node);
    if (node !== root) return children;
    let selected: (typeof children)[number][] | null = null;
    for (const [position, child] of children.entries()) {
      const keys = child.node.kind === "ClassDeclaration" ? classKeys(child.node) : null;
      if (keys === null) { selected?.push(child); continue; }
      selected ??= children.slice(0, position);
      for (const key of keys) selected.push({ node: key, fields: [...child.fields, "computed-key", key.id] });
    }
    return selected ?? children;
  });

export const indexSyntaxTree: IndexSyntaxTree = root => walkSyntaxTree(root, []);


interface HirDataPath {
  readonly parent: HirDataPath | null;
  readonly field: string | number;
}


function hirDataPathText(path: HirDataPath | null): string {
  const fields: (string | number)[] = [];
  for (let current = path; current !== null; current = current.parent) fields.push(current.field);
  const pieces: string[] = ["$"];
  for (const field of fields.reverse()) pieces.push(typeof field === "number" ? `[${field}]` : `.${field}`);
  return pieces.join("");
}
