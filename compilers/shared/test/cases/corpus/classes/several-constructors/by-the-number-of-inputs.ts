class Moment {
    readonly at: int64;
    constructor() { this.at = 7; }
    constructor(at: int64) { this.at = at; }
    constructor(year: int32, month: int32, day: int32) { this.at = int64(year * 10000 + month * 100 + day); }
}
export function run(): int64 { return new Moment().at + new Moment(20).at + new Moment(1, 2, 3).at; }