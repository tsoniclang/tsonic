export const productNames = ["index", "argument-operation", "chapter-syntax", "class-construction", "forwarding-result",
  "operations", "selection-key"];
export const sourceFiles = ["contract", ...productNames].map(name => `packages/host/src/ir-tir/${name}.ts`);
