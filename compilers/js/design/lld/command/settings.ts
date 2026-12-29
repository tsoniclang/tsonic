import { design } from "../design.js";
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";

export function configure(own: mut<Fields>, plan: mut<Plan>): boolean {
    design();
}
