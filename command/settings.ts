import { readExports } from "@command/settings/exports";
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";

export function configure(own: mut<Fields>, plan: mut<Plan>): void {
    readExports(own, plan);
    plan.requestBroker("@tsonic/csharp");
    plan.provider("@tsonic/csharp", "common:pointers");
    plan.requestOffer("@tsonic/csharp");
}
