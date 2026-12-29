export interface Utilization {
    utilization: number;
    active: number;
    idle: number;
}
export class Performance {
    eventLoopUtilization(previous?: Utilization): Utilization;
}
export class IntervalHistogram {
    enable(): boolean;
    disable(): boolean;
    reset(): void;
    readonly min: number;
    readonly max: number;
    readonly mean: number;
    readonly stddev: number;
    percentile(percentile: number): number;
}
export const performance: Performance;
export function monitorEventLoopDelay(): IntervalHistogram;
