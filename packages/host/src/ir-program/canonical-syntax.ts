import type { SyntaxCopyResult } from "../ir-hir/contract.js";
import type { TirBody } from "../ir-tir/contract.js";
import type { InstantiationStop } from "./work.js";
import type { PreparedTypedSyntax } from "./instantiate-syntax.js";
import type { AdmittedTirSyntax } from "./instantiate-tir.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";

export function rewriteBodySyntax(
  rewrite: TypeReferenceRewrite, roots: AdmittedTirSyntax, syntax: PreparedTypedSyntax,
): SyntaxCopyResult<Pick<TirBody, "root" | "params">, InstantiationStop> {
  const projected = syntax.materialize(rewrite, { expressionOf: source => source, declarationOf: source => source, sourceFileOf: source => source });
  if (projected.kind === "refused") return projected;
  const image = projected.value;
  for (const [index, parameter] of roots.params.entries())
    roots.params[index] = image.formalOf(parameter);
  return { kind: "copied", value: { root: image.bodyRootOf(roots.root), params: roots.params } };
}
