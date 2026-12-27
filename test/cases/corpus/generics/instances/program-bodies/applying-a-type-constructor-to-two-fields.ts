type Whole<T> = T;
type Partly<T> = T | null;
class Server<F extends typefn<1>> {
    readonly port: origins<F<int32>, port>;
    readonly secure: origins<F<boolean>, secure>;
    constructor(port: owned<F<int32>>, secure: owned<F<boolean>>) {
        this.port = move(port);
        this.secure = move(secure);
    }
}
function complete(given: Server<Partly>): Server<Whole> {
    return new Server<Whole>(given.port ?? 80, given.secure ?? true);
}
export function run(): int32 {
    const first = complete(new Server<Partly>(null, false));
    const second = complete(new Server<Partly>(443, null));
    return !first.secure && second.secure ? first.port + second.port : 0;
}