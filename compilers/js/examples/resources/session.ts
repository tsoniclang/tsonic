import { drop } from "lang:classes";
export class Stats {
    completed: uint32;
    samples: uint32;

    constructor() {
        this.completed = 0;
        this.samples = 0;
    }
}

class Session {
    stats: mut<Stats>;

    constructor(stats: mut<Stats>) {
        this.stats = stats;
    }

    @drop
    release(this: mut<Session>): void {
        this.stats.completed += 1;
    }
}

function finish(session: owned<Session>, samples: uint32): void {
    session.stats.samples += samples;
}

export function record(stats: mut<Stats>, enabled: boolean, frames: uint32, channels: uint32): void {
    const session = new Session(stats);
    if (enabled) {
        finish(move(session), frames / channels);
    }
}
