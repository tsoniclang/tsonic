import { readExports } from "@command/settings/exports";
import { Plan } from "@command/project/plan";
import { Fields } from "@command/settings/fields";

export function configure(own: mut<Fields>, plan: mut<Plan>): void {
    readExports(own, plan);
    const wrapper = "@tsonic/csharp";
    plan.driver(wrapper, "launch", "common:executor/driver", "launch");
    plan.driver(wrapper, "worker", "common:executor/driver", "worker");
    plan.driver(wrapper, "install", "common:tasks/install", "install");
    plan.driver(wrapper, "frame", "common:tasks/frame", "frame");
    plan.driver(wrapper, "report", "common:executor/loop", "reportUncaught");
    plan.driver(wrapper, "host", "common:host-failure", "raise");
    plan.driver(wrapper, "claim", "common:host-failure", "claim");
    plan.driver(wrapper, "executor", "common:executor/driver", "Executor");
    plan.sourceType(wrapper, "Pointer", "common:pointers", "Pointer");
}
