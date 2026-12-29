import type { ExternalId, InstanceId } from "../../core/storage/key.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// Null means the corresponding facility is absent in this program or selection.
export class DriverBodies implements ImplicitlyCopyable {
    readonly start: InstanceId | null;
    readonly install: InstanceId | null;
    readonly frame: InstanceId | null;
    readonly report: InstanceId | null;

    constructor(
        start: InstanceId | null,
        install: InstanceId | null,
        frame: InstanceId | null,
        report: InstanceId | null,
    ) {
        this.start = start;
        this.install = install;
        this.frame = frame;
        this.report = report;
    }
}

export class Driver implements ImplicitlyCopyable {
    readonly start: InstanceId | null;
    readonly install: InstanceId | null;
    readonly frame: InstanceId | null;
    readonly report: InstanceId | null;
    readonly executor: TypeId | null;
    readonly host: ExternalId | null;
    readonly claim: ExternalId | null;

    constructor(bodies: DriverBodies, executor: TypeId | null, host: ExternalId | null, claim: ExternalId | null) {
        this.start = bodies.start;
        this.install = bodies.install;
        this.frame = bodies.frame;
        this.report = bodies.report;
        this.executor = executor;
        this.host = host;
        this.claim = claim;
    }
}

export const noDriver = new Driver(new DriverBodies(null, null, null, null), null, null, null);

export class EntryPoints implements ImplicitlyCopyable {
    readonly main: InstanceId | null;
    readonly driver: Driver;

    constructor(main: InstanceId | null, driver: Driver) {
        this.main = main;
        this.driver = driver;
    }
}

function externalInRange(id: ExternalId | null, count: uint32): boolean {
    return id === null || id.position < count;
}

export function validDriverIds(driver: Driver, instances: uint32, externals: uint32, types: uint32): boolean {
    return (
        (driver.start === null || driver.start.position < instances) &&
        (driver.install === null || driver.install.position < instances) &&
        (driver.frame === null || driver.frame.position < instances) &&
        (driver.report === null || driver.report.position < instances) &&
        (driver.executor === null || driver.executor.position < types) &&
        externalInRange(driver.host, externals) &&
        externalInRange(driver.claim, externals)
    );
}
