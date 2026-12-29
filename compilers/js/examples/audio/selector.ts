export class Channel {
    level: int32;

    constructor(level: int32) {
        this.level = level;
    }
}

function apply(channel: mut<Channel>, select: (input: mut<Channel>) => mut<int32>, gain: int32): void {
    let level: mut<int32> = select(channel);
    level += gain;
}

export function amplify(channel: mut<Channel>, gain: int32): void {
    apply(channel, (input: mut<Channel>): mut<int32> => input.level, gain);
}
