import { design } from "../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { List } from "@platform/list";
import type { Mark } from "../tree/mark.js";

export class Writer {
    copies: boolean;
    depth: uint32;
    row: uint32;

    constructor(home: string) {
        design();
    }

    text(this: mut<Writer>, part: string): void {
        design();
    }

    mark(this: mut<Writer>, number: uint32, mark: Mark | null): void {
        design();
    }

    record(this: mut<Writer>): void {
        design();
    }

    recorded(this: mut<Writer>): string | null {
        design();
    }

    repeat(this: mut<Writer>, text: string, rows: uint32): void {
        design();
    }

    line(this: mut<Writer>): void {
        design();
    }

    open(this: mut<Writer>): void {
        design();
    }

    close(this: mut<Writer>): void {
        design();
    }

    finish(): string {
        design();
    }
    paths(): List<string> | null {
        design();
    }
    mappings(this: mut<Writer>): string {
        design();
    }
}
