import { sampleUsage } from "common:performance/clock";
import { EventLoopUtilization } from "../perf_hooks/records";

export function usage(previousActive: float64, previousIdle: float64): EventLoopUtilization {
    const current = sampleUsage();
    const active = current.active - previousActive;
    const idle = current.idle - previousIdle;
    const total = active + idle;
    return new EventLoopUtilization(total === 0.0 ? 0.0 : active / total, active, idle);
}
