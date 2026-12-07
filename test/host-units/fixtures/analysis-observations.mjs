import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function bodySummaries(summaries, instance) {
  const { sameInstance } = require("../../../packages/host/dist/ir-types/index.js");
  return summaries.filter(summary => summary.key.kind === "body" && sameInstance(summary.key.execution.instance, instance));
}

export function observeAnalysis(run) {
  const { pipelineWiring } = require("../../../packages/host/dist/pipeline/wiring.js");
  const { componentsOf, bindDeclaredSummary, convergeComponent } = pipelineWiring.summaries;
  const summaries = [];
  let inventory = null;
  try {
    pipelineWiring.summaries.componentsOf = (...args) => {
      const result = componentsOf(...args);
      if (result.kind === "complete") inventory = result.value;
      return result;
    };
    pipelineWiring.summaries.bindDeclaredSummary = (...args) => {
      const result = bindDeclaredSummary(...args);
      if (result.kind === "complete" && result.value.kind === "ok") summaries.push(result.value.value);
      return result;
    };
    pipelineWiring.summaries.convergeComponent = (...args) => {
      const result = convergeComponent(...args);
      if (result.kind === "complete") for (const row of result.value) {
        if (row.result.kind === "ok" && !("kind" in row.result.value)) summaries.push(row.result.value);
      }
      return result;
    };
    const result = run();
    return { result, summaries, inventory };
  } finally {
    pipelineWiring.summaries.componentsOf = componentsOf;
    pipelineWiring.summaries.bindDeclaredSummary = bindDeclaredSummary;
    pipelineWiring.summaries.convergeComponent = convergeComponent;
  }
}
