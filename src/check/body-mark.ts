import { FailureChecks } from "./failures.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class BodyMark implements ImplicitlyCopyable {
    readonly operations: uint32;
    readonly moduleRequests: uint32;
    readonly sites: uint32;
    readonly roots: uint32;
    readonly payloads: uint32;

    readonly skips: uint32;
    readonly checks: uint32;
    readonly retention: uint32;
    readonly replacements: uint32;
    readonly holdings: uint32;
    readonly supplies: uint32;

    constructor(operations: uint32, sites: uint32, roots: uint32, payloads: uint32, failures: FailureChecks, retention: uint32,
        holdings: uint32, replacements: uint32, supplies: uint32, moduleRequests: uint32) {
        this.moduleRequests = moduleRequests;
        this.supplies = supplies;
        this.replacements = replacements;
        this.holdings = holdings;
        this.retention = retention;
        this.skips = failures.skips();
        this.checks = failures.count();
        this.operations = operations;
        this.sites = sites;
        this.roots = roots;
        this.payloads = payloads;
    }
}
