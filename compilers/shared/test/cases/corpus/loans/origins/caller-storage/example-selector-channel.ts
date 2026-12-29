export class Channel {
    level: int32;

    constructor(level: int32) { this.level = level; }
}

function apply(channel: mut<Channel>, select: (input: mut<Channel>) => mut<int32>, gain: int32): void {
    let level: mut<int32> = select(channel);
    level += gain;
}

export function amplify(channel: mut<Channel>, gain: int32): void {
    apply(channel, (input: mut<Channel>): mut<int32> => input.level, gain);
}
export function amplifyObserve(): int32[] {
    let channel = new Channel(3);
    amplify(channel, 39);
    return [channel.level];
}