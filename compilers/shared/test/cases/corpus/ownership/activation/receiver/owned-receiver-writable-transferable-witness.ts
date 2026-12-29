interface Finish<T>{finish(this:owned<this>):T;}
class Good implements Finish<Good>{value:int32;constructor(value:int32){this.value=value;}finish(this:owned<Good>):Good{this.value=this.value+1;return move(this);}}
export function run(input:int32):int32{const done=new Good(input).finish();return done.value;}