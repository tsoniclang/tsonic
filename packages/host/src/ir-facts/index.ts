import { admitArtifactIdentity as admitArtifact, admitBindingIdentity as admitBindings, admitSelectionIdentity as admitSelection,
  admitStorageIdentity as admitStorage } from "./verification.js";
import type { DependencyReasonData, SummaryIdentity } from "./contract.js";
import { admitSummaryIdentity as admitIdentity, dependencyReasonData as reasonData, summaryKey as identifySummary, summaryPositionKey as identifyPosition } from "./summary-key.js";
import { compareBoundActivations as compareActivations, fieldProjectionIdentityData as identifyFieldProjection } from "./relational-keys.js";
import { conditionAnd as andConditions, conditionOr as orConditions, conditionEquals as equalConditions, conditionSubstitute as substituteConditions } from "./conditions.js";
import type { ConditionAnd, ConditionOr, ConditionEquals, ConditionSubstitute } from "./contract.js";
import type { ApplySummary, BindInitialization, StaticDeclarationKey, StaticInitializationCellOf, StaticInitializationOf, SummaryEquals } from "./contract.js";
import type { AdmitArtifactIdentity, AdmitBindingIdentity, AdmitSelectionIdentity, AdmitStorageIdentity, AdmitSummaryIdentity, CompareBoundActivations,
  EscapeTargetKey, FieldProjectionIdentityData, SummaryPositionKey } from "./contract.js";
import { escapeTargetKey as identifyEscapeTarget } from "./escape-key.js";
import { applySummary as apply, projectCallFields as projectFields } from "./apply-summary.js";
import { applyInitialization as bind, staticDeclarationKey as keyStaticDeclaration, staticInitializationCellOf as readStaticCell, staticInitializationOf as applyStatics } from "./apply-initialization.js";
import { summaryEquals as equalSummaries } from "./summary-equals.js";
import type { ProjectCallFields } from "./contract.js";

export const conditionAnd: ConditionAnd = andConditions;
export const conditionOr: ConditionOr = orConditions;
export const conditionEquals: ConditionEquals = equalConditions;
export const conditionSubstitute: ConditionSubstitute = substituteConditions;

export const projectCallFields: ProjectCallFields = projectFields;
export const summaryKey: SummaryIdentity = identifySummary;
export const dependencyReasonData: DependencyReasonData = reasonData;
export const summaryPositionKey: SummaryPositionKey = identifyPosition;
export const escapeTargetKey: EscapeTargetKey = identifyEscapeTarget;
export const admitSummaryIdentity: AdmitSummaryIdentity = admitIdentity;
export const admitArtifactIdentity: AdmitArtifactIdentity = admitArtifact;
export const admitBindingIdentity: AdmitBindingIdentity = admitBindings;
export const admitSelectionIdentity: AdmitSelectionIdentity = admitSelection;
export const fieldProjectionIdentityData: FieldProjectionIdentityData = identifyFieldProjection;
export const admitStorageIdentity: AdmitStorageIdentity = admitStorage;
export const compareBoundActivations: CompareBoundActivations = compareActivations;
export const applySummary: ApplySummary = apply;
export const bindInitialization: BindInitialization = bind;
export const staticInitializationCellOf: StaticInitializationCellOf = readStaticCell;
export const staticDeclarationKey: StaticDeclarationKey = keyStaticDeclaration;
export const staticInitializationOf: StaticInitializationOf = applyStatics;
export const summaryEquals: SummaryEquals = equalSummaries;
