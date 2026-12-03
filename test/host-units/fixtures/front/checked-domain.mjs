import { checkedSourceViews } from "../../../../packages/host/dist/pipeline/checked-inputs.js";

export function checkedDomain(checked, hir) {
  const nodes = hir.indexSyntaxTree(checked.tree);
  const views = checkedSourceViews([{ module: checked, nodes }]);
  const callableFamilyOf = definition => {
    for (const family of checked.callableFamilies) {
      if (family.implementation === definition) return { kind: "implementation", family };
      const ordinal = family.headers.indexOf(definition);
      if (ordinal >= 0) return { kind: "header", ordinal, family };
    }
    return null;
  };
  return { nodes, nodeOf: views.nodeOf, localExists: views.localExists, bodyOf: views.bodies, sources: views,
    declarationSourceOf: views.declarationSourceOf, callableFamilyOf };
}
