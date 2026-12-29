import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { Frame } from "./frame/frame.js";
import { Plan } from "./slots/plan.js";
import { Source } from "./frame/source.js";
import { type Written } from "./control/suspend.js";

export function writeBody(frame: mut<Frame>, source: Source, plan: Plan): Written {
    design();
}
