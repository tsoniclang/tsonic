class Moment {
    readonly at: int64;
    constructor() { this.at = 7; }
    constructor(at: int64) { this.at = at; }
    constructor(year: int32, month: int32, day: int32) { this.at = int64(year * 10000 + month * 100 + day); }
}
function late(m: Moment): boolean { return m.at > 100; }
export function run(): boolean { return late(new Moment(1, 2, 3)) && !late(new Moment()); }