type Id<T>=T;
class Hold<F extends typefn<1>,T>{v:F<T>|null;constructor(){this.v=null;}}
export function run():int32{let item=new Hold<Id,int32>();const before=item.v??-1;item.v=42;return before*100+(item.v??0);}