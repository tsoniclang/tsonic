import type {
  IntrinsicAwaitRouteOf,
  CaptureRequiresLocation, SameCaptureSource, IntegerArgumentFitOf, IntegerEmbeddingMatches, IsIntegerArgumentFit, ScalarEmbeddingOf,
  InferredPartsOf, InferredPartKey, CompareContributionKeys,
} from "./contract.js";
import { inferredPartsOf as partsOf, inferredPartKey as partKey } from "./inferred-parts.js";
import { compareContribution } from "./contribution-order.js";
import { requiresLocation, sameSource } from "./capture-law.js";
import { intrinsicAwaitRouteOf as awaitRoute } from "./suspension.js";
import { integerArgumentFitOf as integerFit, integerEmbeddingMatches as matchesInteger, isIntegerArgumentFit as integerFitKind, scalarEmbeddingOf as scalarEmbedding } from "./embedding.js";

export const scalarEmbeddingOf: ScalarEmbeddingOf = scalarEmbedding;
export const intrinsicAwaitRouteOf: IntrinsicAwaitRouteOf = awaitRoute;
export const integerArgumentFitOf: IntegerArgumentFitOf = integerFit;
export const integerEmbeddingMatches: IntegerEmbeddingMatches = matchesInteger;
export const isIntegerArgumentFit: IsIntegerArgumentFit = integerFitKind;

export const inferredPartsOf: InferredPartsOf = partsOf;
export const inferredPartKey: InferredPartKey = partKey;
export const compareContributionKeys: CompareContributionKeys = compareContribution;
export const captureRequiresLocation: CaptureRequiresLocation = requiresLocation;
export const sameCaptureSource: SameCaptureSource = sameSource;
