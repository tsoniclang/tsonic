export class Interval implements ImplicitlyCopyable {
    readonly start: int32;
    readonly stop: int32;

    constructor(start: int32, stop: int32) {
        if (start > stop) throw new Error("Reversed interval");
        this.start = start;
        this.stop = stop;
    }

    include(value: int32): Interval {
        const low = value < this.start ? value : this.start;
        const high = value > this.stop ? value : this.stop;
        return new Interval(low, high);
    }
}
