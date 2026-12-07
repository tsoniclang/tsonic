import type {
  ConstantKeyOfMir, HasMirValueReadAt, IsMirCompletionControl, LocalOwnershipOfMir, MirDispatchRoleOf, PrepareMirExecutionGraph, ProjectMirConstantOrdinals, ProjectMirValues, TransferMirCompletion, VerifyMir, VisitMirControlEdges, VisitMirStorageExposures,
} from "./contract.js";
import type { MirInvocationFailureOf } from "./contract.js";
import { mirInvocationFailureOf as invocationFailure } from "./operation-failure.js";
import { ownershipOfMode } from "./local-ownership.js";
import { constantKey, verifyBody } from "./verify.js";
import { projectMirConstantOrdinals as constantOrdinalProjection } from "./constant-projection.js";
import { projectMirValues as valuesProjection } from "./project-values.js";
import { isCompletionControl, visitControlEdges } from "./verify-control.js";
import { prepareExecutionGraph, transferCompletion } from "./completion.js";
import { hasValueReadAt, visitStorageExposures } from "./storage-exposures.js";

export const mirInvocationFailureOf: MirInvocationFailureOf = invocationFailure;
export const verifyMir: VerifyMir = (body, context) => verifyBody(body, context);
export const constantKeyOfMir: ConstantKeyOfMir = (type, value) => constantKey(type, value);
export const localOwnershipOfMir: LocalOwnershipOfMir = ownershipOfMode;
export const projectMirConstantOrdinals: ProjectMirConstantOrdinals = constantOrdinalProjection;
export const projectMirValues: ProjectMirValues = valuesProjection;
export const visitMirControlEdges: VisitMirControlEdges = visitControlEdges;
export const visitMirStorageExposures: VisitMirStorageExposures = visitStorageExposures;
export const hasMirValueReadAt: HasMirValueReadAt = hasValueReadAt;
export const isMirCompletionControl: IsMirCompletionControl = isCompletionControl;
export const transferMirCompletion: TransferMirCompletion = transferCompletion;
export const prepareMirExecutionGraph: PrepareMirExecutionGraph = prepareExecutionGraph;
export const mirDispatchRoleOf: MirDispatchRoleOf = callee => callee.kind === "virtual" ? "method"
  : callee.kind === "iterator" ? callee.role
  : callee.kind === "accessor" && callee.endpoint.role === "api-body" ? callee.role : null;
