class Log {
    n:int32;
    constructor(){this.n=0;}
}
class Stamp {
    log:mut<Log>;
    constructor(log:mut<Log>){this.log=log;}
    @drop note(this:mut<Stamp>):void{this.log.n+=1;}
}
export function run():int32 {
    let a=new Log();
    let b=new Log();
    {
        let pair:Stamp[2]=[new Stamp(a),new Stamp(b)];
    }
    return a.n*10+b.n;
}