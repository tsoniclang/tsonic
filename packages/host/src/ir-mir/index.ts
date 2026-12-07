import type {
  ConstantKeyOfMir, HasMirValueReadAt, IsMirCompletionControl, LocalOwnershipOfMir, MirDispatchRoleOf, ParseMir, PrepareMirExecutionGraph, PrintMir, ProjectMirConstantKey, ProjectMirConstantOrdinals, ProjectMirValues, TransferMirCompletion, VerifyMir, VisitMirControlEdges, VisitMirStorageExposures,
} from "./contract.js";
import type { CreateMirArrayPlanCodec } from "./contract.js";
import type { MirInvocationFailureOf } from "./contract.js";
import { mirInvocationFailureOf as invocationFailure } from "./operation-failure.js";
import { ownershipOfMode } from "./local-ownership.js";
import { parseBody, readAt } from "./parse.js";
import { createNativeArrayPlanWire } from "./text-decisions.js";
import { writeWireText } from "./text.js";
import { printBody } from "./print.js";
import { constantKey, verifyBody } from "./verify.js";
import { projectMirConstantKey as constantKeyProjection, projectMirConstantOrdinals as constantOrdinalProjection } from "./constant-projection.js";
import { projectMirValues as valuesProjection } from "./project-values.js";
import { isCompletionControl, visitControlEdges } from "./verify-control.js";
import { prepareExecutionGraph, transferCompletion } from "./completion.js";
import { hasValueReadAt, visitStorageExposures } from "./storage-exposures.js";

export const mirInvocationFailureOf: MirInvocationFailureOf = invocationFailure;
export const printMir: PrintMir = body => printBody(body);
export const parseMir: ParseMir = text => parseBody(text);
export const createMirArrayPlanCodec: CreateMirArrayPlanCodec = () => {
  const wire = createNativeArrayPlanWire();
  return { parse: (text, offset) => readAt(wire, text, offset, false), write: (plan, write) => writeWireText(wire, plan, write) };
};
export const verifyMir: VerifyMir = (body, context) => verifyBody(body, context);
export const constantKeyOfMir: ConstantKeyOfMir = (type, value) => constantKey(type, value);
export const localOwnershipOfMir: LocalOwnershipOfMir = ownershipOfMode;
export const projectMirConstantKey: ProjectMirConstantKey = constantKeyProjection;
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
