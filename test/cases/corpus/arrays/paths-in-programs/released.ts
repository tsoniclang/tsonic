class Log { n:int32; constructor(){this.n=0;} }
class Stamp {
    log:mut<Log>;
    constructor(log:mut<Log>){this.log=log;}
    @drop note(this:mut<Stamp>):void{this.log.n+=1;}
}
function make(log:mut<Log>,flag:boolean):origins<Stamp|null, log>{
    return flag ? new Stamp(log) : null;
}
export function run(flag:boolean):int32 {
    let log=new Log();
    {
        let stamp=make(log,flag);
        if(stamp!==null){const taken=move(stamp);stamp=null;}
    }
    return log.n;
}