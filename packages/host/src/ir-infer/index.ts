import type {
  IntrinsicAwaitRouteOf,
  CaptureRequiresLocation, SameCaptureSource, InferenceBindingSites, IntegerArgumentFitOf, IntegerEmbeddingMatches, IsIntegerArgumentFit, ScalarEmbeddingOf,
  ParseConstraints, ParseContributions, ParseInferenceGroup, ParseSolution,
  PrintConstraints, PrintContributions, PrintInferenceGroup, PrintSolution, VerifyInference, InferredPartsOf, InferredPartKey, CompareContributionKeys,
} from "./contract.js";
import { printDocument } from "./print.js";
import { readConstraints, readContributions, readGroup, readSolution } from "./parse.js";
import { verifyInput } from "./verify.js";
import { inferredPartsOf as partsOf, inferredPartKey as partKey } from "./inferred-parts.js";
import { compareContribution } from "./verify-contributions.js";
import { requiresLocation, sameSource } from "./capture-law.js";
import { visitBindings } from "./verify-solution.js";
import { intrinsicAwaitRouteOf as awaitRoute } from "./suspension.js";
import { integerArgumentFitOf as integerFit, integerEmbeddingMatches as matchesInteger, isIntegerArgumentFit as integerFitKind, scalarEmbeddingOf as scalarEmbedding } from "./embedding.js";

export const scalarEmbeddingOf: ScalarEmbeddingOf = scalarEmbedding;
export const intrinsicAwaitRouteOf: IntrinsicAwaitRouteOf = awaitRoute;
export const integerArgumentFitOf: IntegerArgumentFitOf = integerFit;
export const integerEmbeddingMatches: IntegerEmbeddingMatches = matchesInteger;
export const isIntegerArgumentFit: IsIntegerArgumentFit = integerFitKind;

export const printConstraints: PrintConstraints = constraints => printDocument({ kind: "ConstraintSet", value: constraints });
export const parseConstraints: ParseConstraints = readConstraints;
export const printContributions: PrintContributions = contributions => {
  const fragments: string[] = [];
  for (const [index, contribution] of contributions.entries()) {
    if (contribution === undefined) throw new TypeError(`Missing inline value at $[${index}].`);
    fragments.push(printDocument({ kind: "AtomicContribution", value: contribution }, `$[${index}]`));
  }
  return fragments.join("\n");
};
export const parseContributions: ParseContributions = readContributions;
export const printInferenceGroup: PrintInferenceGroup = group => printDocument({ kind: "InferenceGroup", value: group });
export const parseInferenceGroup: ParseInferenceGroup = readGroup;
export const printSolution: PrintSolution = solution => printDocument({ kind: "Solution", value: solution });
export const parseSolution: ParseSolution = readSolution;
export const verifyInference: VerifyInference = verifyInput;
export const inferredPartsOf: InferredPartsOf = partsOf;
export const inferredPartKey: InferredPartKey = partKey;
export const compareContributionKeys: CompareContributionKeys = compareContribution;
export const captureRequiresLocation: CaptureRequiresLocation = requiresLocation;
export const sameCaptureSource: SameCaptureSource = sameSource;
export const inferenceBindingSites: InferenceBindingSites = input => {
  const sites: ReturnType<InferenceBindingSites>[number][] = [];
  visitBindings(input, (_vector, site, definition) => { sites.push({ site, definition }); }, () => {});
  return sites;
};
