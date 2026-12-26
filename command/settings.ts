import { readExports } from "@command/settings/exports";
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";

export function configure(own: mut<Fields>, plan: mut<Plan>): string | null {
    readExports(own, plan);
    const project = own.text("project");
    if (project === null) return null;
    return project.text;
}
