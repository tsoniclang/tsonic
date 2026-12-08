import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function analyzeWithObservations(request) {
  const { analyzeHostProgram } = require("../../../packages/host/dist/pipeline/index.js");
  const { pipelineWiring } = require("../../../packages/host/dist/pipeline/wiring.js");
  const { instanceKey } = require("../../../packages/host/dist/ir-types/index.js");
  const { analyzeBodyRound } = pipelineWiring.bodyAnalysis;
  const observations = new Map();
  try {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = (deps, input) => analyzeBodyRound({ ...deps,
      observationOf(account, instance, at) {
        const result = deps.observationOf(account, instance, at);
        if (result.kind === "complete" && result.value !== null) {
          const identity = instanceKey(instance);
          let rows = observations.get(identity);
          if (rows === undefined) observations.set(identity, rows = new Map());
          const previous = rows.get(at.node);
          assert.equal(previous === undefined || previous === result.value, true);
          rows.set(at.node, result.value);
        }
        return result;
      },
    }, input);
    return { result: analyzeHostProgram(request), observations };
  } finally {
    pipelineWiring.bodyAnalysis.analyzeBodyRound = analyzeBodyRound;
  }
}

export function observationsOf(observations, bodies) {
  const { instanceKey } = require("../../../packages/host/dist/ir-types/index.js");
  return bodies.flatMap(body => body.kind === "selected"
    ? Array.from(observations.get(instanceKey(body.instance))?.values() ?? []).sort((left, right) => left.node - right.node)
    : []);
}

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
