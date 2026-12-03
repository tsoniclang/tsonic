import type { AttachDefault, Elaborate, ElaborateSelectedCall, ElaborateSelectedConversion } from "./contract.js";
import { elaborateBody, elaborateSelectedCall as selectedCall, elaborateSelectedConversion as selectedConversion } from "./elaborate.js";
import { attachDefault as attachPlacedDefault } from "./module.js";

export const elaborate: Elaborate = elaborateBody;
export const elaborateSelectedCall: ElaborateSelectedCall = selectedCall;
export const elaborateSelectedConversion: ElaborateSelectedConversion = selectedConversion;
export const attachDefault: AttachDefault = attachPlacedDefault;
