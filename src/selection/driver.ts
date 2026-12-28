// LLD 11 §4. Selection owns reachability. Driver ids are local to that selection.
import type { ImplicitlyCopyable } from "@platform/core";
import { type Driver, validDriverIds } from "@program/rows/driver";
import type { ExternalRules } from "@source/external";
import type { ExternalId, InstanceId } from "@core/storage/key";

export class Service implements ImplicitlyCopyable {
    readonly name: string;
    readonly executor: boolean;

    constructor(name: string, executor: boolean) {
        if (name.isEmpty) throw new Error("Missing selected service");
        this.name = name;
        this.executor = executor;
    }

    // The supplier is already closed. enter supplies its receiver to
    // Action<Executor>. The other two paths take an ordinary Action.
    callback(rules: ExternalRules, operand: uint32, caller: string): string {
        const context = rules.input(operand).executor;
        if (context === null) return this.executor ? "() => " + this.call(caller, []) : this.name;
        if (!context.fresh) return this.executor ? this.name : "_ => " + this.call("", []);
        if (this.executor) throw new Error("Fresh supplier requires an outside executor");
        return this.name;
    }

    call(caller: string, operands: string[]): string {
        if (this.executor && caller.isEmpty) throw new Error("Missing caller executor");
        const prefix = this.executor ? caller + (operands.count === 0 ? "" : ", ") : "";
        return this.name + "(" + prefix + operands.join(", ") + ")";
    }
}

export function nativeService(name: string, rules: ExternalRules): Service {
    return new Service(name, rules.effects.needsExecutor);
}

export interface SelectedServices {
    instance(id: InstanceId): Service;
    external(id: ExternalId): Service;
}

function link(services: SelectedServices, id: ExternalId | null): Service | null {
    if (id === null) return null;
    return services.external(id);
}

export class DriverCalls {
    readonly start: Service | null;
    readonly suspend: Service | null;
    readonly uncaught: Service | null;
    readonly host: Service | null;
    readonly claim: Service | null;

    constructor(driver: Driver, instances: uint32, externals: uint32, services: SelectedServices) {
        if (!validDriverIds(driver, instances, externals)) throw new Error("Invalid selected driver");
        const start = driver.start;
        this.start = start === null ? null : services.instance(start);
        this.suspend = link(services, driver.suspend);
        this.uncaught = link(services, driver.uncaught);
        this.host = link(services, driver.host);
        this.claim = link(services, driver.claim);
    }

    entry(main: Service, caller: string): string {
        return (this.start ?? main).call(caller, []);
    }

    registration(caller: string, stop: string, registration: string): string {
        const service = this.suspend;
        if (service === null) throw new Error("Missing selected suspension");
        return stop + " = " + service.call(caller, [registration]);
    }

    report(caller: string, failure: string): string {
        const service = this.uncaught;
        if (service === null) throw new Error("Missing uncaught route");
        return service.call(caller, [failure]);
    }

    preserve(caller: string, payload: string): string {
        const service = this.host;
        if (service === null) throw new Error("Missing host failure route");
        return service.call(caller, [payload]);
    }

    offer(caller: string, error: string): string {
        const service = this.claim;
        if (service === null) throw new Error("Missing exclusive failure claim");
        return service.call(caller, ["ref " + error]);
    }
}
