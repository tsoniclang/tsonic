export const productNames = ["index", "print", "parse", "text-layouts", "text-construction", "text-syntax-construction", "text-model", "text-body", "text-phase-values",
  "argument-operation", "bound-type-image", "class-construction", "text-class-construction", "verify-construction", "verify-interface-view", "forwarding-result",
  "text-phase-declarations", "text-type-values", "text-rule-decisions", "text-rule-inputs", "text-causes", "text-captures", "text-memory", "text-iterator",
  "text-syntax-values", "text-syntax-statements", "text-syntax-types", "text-syntax-jsx", "text-syntax-docs",
  "verify", "verify-occurrences", "verify-applications", "verify-instances", "verify-interface", "verify-class", "verify-iterator", "chapter-syntax", "selection-key", "syntax-compare", "syntax-compare-common",
  "syntax-compare-values", "syntax-compare-statements", "syntax-compare-types", "syntax-compare-jsx", "syntax-compare-docs"];
export const sourceFiles = ["contract", ...productNames].map(name => `packages/host/src/ir-tir/${name}.ts`);
