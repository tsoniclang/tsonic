import { Map } from "../collections";
import { after, next, end, find, isEmpty, slice, split, start as textStart, startsWith, trim } from "../text";
import type { CpuSample } from "platform:os";
import { decimal, fields, natural } from "./procfs";

function invalid(): never {
    throw new Error("Invalid processor observation");
}

function processor(text: string): uint32 {
    const id = natural(text);
    if (id > 4294967295) {
        invalid();
    }
    return uint32(id);
}

function counters(stats: string): Map<uint32, string> {
    let rows = new Map<uint32, string>();
    for (const line of stats.split("\n")) {
        if (!line.startsWith("cpu")) {
            continue;
        }
        const columns = fields(line);
        const name = columns[0];
        if (name === "cpu") {
            continue;
        }
        const start = name.after(name.textStart(), "cpu");
        if (start === null) {
            invalid();
        }
        const id = processor(name.slice(start));
        if (rows.get(id) !== null) {
            invalid();
        }
        rows.set(id, line);
    }
    return move(rows);
}

function times(line: string, frequency: int64): float64[5] {
    const columns = fields(line);
    if (columns.len() < 7) {
        invalid();
    }
    const scale = 1000.0 / float64(frequency);
    const user = natural(columns[1]);
    const nice = natural(columns[2]);
    const system = natural(columns[3]);
    const idle = natural(columns[4]);
    natural(columns[5]);
    const irq = natural(columns[6]);
    return [
        float64(user) * scale,
        float64(nice) * scale,
        float64(system) * scale,
        float64(idle) * scale,
        float64(irq) * scale,
    ];
}

class Processor {
    id: uint32 | null;
    model: string;
    speed: uint32;

    constructor(block: string) {
        this.id = null;
        this.model = "unknown";
        this.speed = 0;
        for (const line of block.split("\n")) {
            const colon = line.find(":");
            if (colon === null) {
                continue;
            }
            const key = line.slice(line.textStart(), colon).trim();
            const value = line.slice(line.next(colon) ?? line.end()).trim();
            if (key === "processor") {
                if (this.id !== null) {
                    invalid();
                }
                this.id = processor(value);
            } else if (key === "model name" && !value.isEmpty()) {
                this.model = value;
            } else if (key === "cpu MHz") {
                const mhz = decimal(value);
                if (mhz >= 4294967296.0) {
                    invalid();
                }
                this.speed = uint32(mhz);
            }
        }
    }
}

export function cpuSnapshot(info: string, stats: string, ticksPerSecond: int64): CpuSample[] {
    if (ticksPerSecond <= 0) {
        invalid();
    }
    const rows = counters(stats);
    let seen = new Map<uint32, boolean>();
    let result: CpuSample[] = [];
    for (const block of info.split("\n\n")) {
        const cpu = new Processor(block);
        const id = cpu.id;
        if (id === null) {
            continue;
        }
        if (seen.get(id) !== null) {
            invalid();
        }
        seen.set(id, true);
        const row = rows.get(id);
        if (row !== null) {
            result.push({ model: cpu.model, speed: cpu.speed, times: times(row, ticksPerSecond) });
        }
    }
    return move(result);
}
