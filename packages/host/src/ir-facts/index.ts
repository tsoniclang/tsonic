import type {
  ParseDependencyInventory, ParseFacts, ParseMetadata, ParseSummary, PrintDependencyInventory, PrintFacts, PrintMetadata, PrintSummary,
  VerifyDependencyInventory, VerifyFacts, VerifyLiveness, VerifyMetadata, VerifySummary, SummaryIdentity, PrintObservations, ParseObservations, VerifyObservations,
} from "./contract.js";
import { parseDependencyInventory as readInventory, parseFacts as readFacts, parseMetadata as readMetadata, parseObservations as readObservations, parseSummary as readSummary } from "./parse.js";
import { printDependencyInventory as writeInventory, printFacts as writeFacts, printMetadata as writeMetadata, printObservations as writeObservations, printSummary as writeSummary } from "./print.js";
import { verifyDependencyInventory as checkInventory } from "./verify-dependencies.js";
import { argumentTransportKey as identifyTransport, compareBoundActivations as compareActivations,
  compareConstructionAlternatives as compareConstruction, verifyFacts as checkFacts } from "./verify-facts.js";
import { admitArtifactIdentity as admitArtifact, admitBindingIdentity as admitBindings, admitSelectionIdentity as admitSelection,
  admitStorageIdentity as admitStorage } from "./verification.js";
import { verifyLiveness as checkLiveness } from "./verify-liveness.js";
import { verifyMetadata as checkMetadata } from "./verify-metadata.js";
import { verifySummary as checkSummary } from "./verify-summary.js";
import type { DependencyReasonData } from "./contract.js";
import { admitSummaryIdentity as admitIdentity, dependencyReasonData as reasonData, summaryKey as identifySummary, summaryPositionKey as identifyPosition } from "./summary-key.js";
import { verifyObservations as checkObservations } from "./verify-observations.js";
import { fieldProjectionIdentityData as identifyFieldProjection } from "./verify-relations.js";
import { conditionAnd as andConditions, conditionOr as orConditions, conditionEquals as equalConditions, conditionSubstitute as substituteConditions } from "./conditions.js";
import type { ConditionAnd, ConditionOr, ConditionEquals, ConditionSubstitute } from "./contract.js";
import type { ApplySummary, BindInitialization, StaticDeclarationKey, StaticInitializationCellOf, StaticInitializationOf, SummaryEquals } from "./contract.js";
import type { AdmitArtifactIdentity, AdmitBindingIdentity, AdmitSelectionIdentity, AdmitStorageIdentity, AdmitSummaryIdentity, ArgumentTransportKey, CompareBoundActivations,
  CompareConstructionAlternatives, EscapeTargetKey, FieldProjectionIdentityData, SummaryPositionKey } from "./contract.js";
import { escapeTargetKey as identifyEscapeTarget } from "./escape-key.js";
import { applySummary as apply, projectCallFields as projectFields } from "./apply-summary.js";
import { applyInitialization as bind, staticDeclarationKey as keyStaticDeclaration, staticInitializationCellOf as readStaticCell, staticInitializationOf as applyStatics } from "./apply-initialization.js";
import { summaryEquals as equalSummaries } from "./summary-equals.js";
import type { BoundsRechecksOf, CountedLoopsOf, FieldRefinementsOf, ProjectCallFields } from "./contract.js";
import { boundsRechecks } from "./bounds-rechecks.js";
import { countedLoops } from "./counted-loops.js";
import { fieldRefinements } from "./field-refinements.js";

export const conditionAnd: ConditionAnd = andConditions;
export const conditionOr: ConditionOr = orConditions;
export const conditionEquals: ConditionEquals = equalConditions;
export const conditionSubstitute: ConditionSubstitute = substituteConditions;

export const printFacts: PrintFacts = writeFacts;
export const parseFacts: ParseFacts = readFacts;
export const verifyFacts: VerifyFacts = checkFacts;
export const countedLoopsOf: CountedLoopsOf = countedLoops;
export const boundsRechecksOf: BoundsRechecksOf = boundsRechecks;
export const fieldRefinementsOf: FieldRefinementsOf = fieldRefinements;
export const projectCallFields: ProjectCallFields = projectFields;
export const verifyLiveness: VerifyLiveness = checkLiveness;
export const printObservations: PrintObservations = writeObservations;
export const parseObservations: ParseObservations = readObservations;
export const verifyObservations: VerifyObservations = checkObservations;
export const printSummary: PrintSummary = writeSummary;
export const parseSummary: ParseSummary = readSummary;
export const verifySummary: VerifySummary = checkSummary;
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
export const argumentTransportKey: ArgumentTransportKey = identifyTransport;
export const compareBoundActivations: CompareBoundActivations = compareActivations;
export const compareConstructionAlternatives: CompareConstructionAlternatives = compareConstruction;
export const applySummary: ApplySummary = apply;
export const bindInitialization: BindInitialization = bind;
export const staticInitializationCellOf: StaticInitializationCellOf = readStaticCell;
export const staticDeclarationKey: StaticDeclarationKey = keyStaticDeclaration;
export const staticInitializationOf: StaticInitializationOf = applyStatics;
export const summaryEquals: SummaryEquals = equalSummaries;
export const printMetadata: PrintMetadata = writeMetadata;
export const parseMetadata: ParseMetadata = readMetadata;
export const verifyMetadata: VerifyMetadata = checkMetadata;
export const printDependencyInventory: PrintDependencyInventory = writeInventory;
export const parseDependencyInventory: ParseDependencyInventory = readInventory;
export const verifyDependencyInventory: VerifyDependencyInventory = checkInventory;
