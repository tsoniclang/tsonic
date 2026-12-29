// The fields of `js` in `tsonic.json`.
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";
import { readExports } from "@command/settings/exports";

// Reads the fields. The result says whether the output can start threads.
export function configure(own: mut<Fields>, plan: mut<Plan>): boolean {
    // ES modules remain portable. The installation supplies the failure factory.
    plan.runtime("@tsonic/javascript");
    readExports(own, plan);
    const worker = own.truth("worker");
    return worker !== null && worker.value;
}
