export const productNames = ["index", "visit-layouts", "visit-model", "visit-body", "visit-phase-values",
  "argument-operation", "bound-type-image", "class-construction", "visit-class-construction", "verify-construction", "verify-interface-view", "forwarding-result",
  "visit-phase-declarations", "visit-type-values", "visit-rule-decisions", "visit-rule-inputs", "visit-causes", "visit-captures", "visit-memory", "visit-iterator",
  "visit-syntax-values", "visit-syntax-statements", "visit-syntax-types", "visit-syntax-jsx", "visit-syntax-docs",
  "verify", "verify-occurrences", "verify-applications", "verify-instances", "verify-interface", "verify-class", "verify-iterator", "chapter-syntax", "selection-key", "syntax-compare", "syntax-compare-common",
  "syntax-compare-values", "syntax-compare-statements", "syntax-compare-types", "syntax-compare-jsx", "syntax-compare-docs"];
export const sourceFiles = ["contract", ...productNames].map(name => `packages/host/src/ir-tir/${name}.ts`);
