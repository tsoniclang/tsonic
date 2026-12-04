import type { CompleteArgumentSelection, ConstraintsOf, GroupsOf, ResumeConstraintsOf, ResumeSolveGroup, SelectAuthoredOffer, SolveGroup } from "./contract.js";
import { partition } from "./groups.js";
import { constraintsOf as constraintSystem, resumeConstraintsOf as resumeConstraintSystem } from "./constraints.js";
import { resumeSolveGroup as resumeSolution, solveGroup as solution } from "./solve.js";
import { selectAuthoredOffer as selectOffer } from "./authored-call.js";
import { completeArgumentSelection as completeArguments } from "./construction-target.js";

export const groupsOf: GroupsOf = partition;
export const constraintsOf: ConstraintsOf = constraintSystem;
export const resumeConstraintsOf: ResumeConstraintsOf = resumeConstraintSystem;
export const solveGroup: SolveGroup = solution;
export const resumeSolveGroup: ResumeSolveGroup = resumeSolution;
export const selectAuthoredOffer: SelectAuthoredOffer = selectOffer;
export const completeArgumentSelection: CompleteArgumentSelection = completeArguments;
