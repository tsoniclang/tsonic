export class EventLoopUtilization {
    readonly utilization: float64;
    readonly active: float64;
    readonly idle: float64;

    constructor(utilization: float64, active: float64, idle: float64) {
        this.utilization = utilization;
        this.active = active;
        this.idle = idle;
    }
}
