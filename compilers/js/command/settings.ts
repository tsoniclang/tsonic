// The fields of `js` in `tsonic.json`.
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";
import { readExports } from "@command/settings/exports";

// Reads the fields. The result says whether the output can start threads.
export function configure(own: mut<Fields>, plan: mut<Plan>): boolean {
    const wrapper = "@tsonic/javascript";
    plan.driver(wrapper, "launch", "common:executor/driver", "launch");
    plan.driver(wrapper, "worker", "common:executor/driver", "worker");
    plan.driver(wrapper, "executor", "common:executor/driver", "Executor");
    plan.driver(wrapper, "install", "common:tasks/install", "install");
    plan.driver(wrapper, "frame", "common:tasks/frame", "frame");
    plan.driver(wrapper, "report", "common:executor/loop", "reportUncaught");
    plan.driver(wrapper, "host", "common:host-failure", "raise");
    plan.driver(wrapper, "claim", "common:host-failure", "claim");
    readExports(own, plan);
    const worker = own.truth("worker");
    return worker !== null && worker.value;
}
