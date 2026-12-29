import { design } from "../../design.js";
import { type List } from "@platform/list";
import { type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { Mark } from "../tree/mark.js";

export class Spot implements ImplicitlyCopyable {
    readonly line: uint32;
    readonly column: uint32;

    constructor(line: uint32, column: uint32) {
        design();
    }
}

export class Mapping {
    constructor(home: string) {
        design();
    }

    segment(this: mut<Mapping>, spot: Spot, number: uint32, mark: Mark | null): void {
        design();
    }

    paths(): List<string> | null {
        design();
    }

    finish(this: mut<Mapping>): string {
        design();
    }
}
