class Pair<A,B> { constructor() {} }
type Chain0<T> = Pair<T,T>;
type Chain1<T> = Pair<Chain0<T>,Chain0<T>>;
type Chain2<T> = Pair<Chain1<T>,Chain1<T>>;
type Chain3<T> = Pair<Chain2<T>,Chain2<T>>;
type Chain4<T> = Pair<Chain3<T>,Chain3<T>>;
type Chain5<T> = Pair<Chain4<T>,Chain4<T>>;
type Chain6<T> = Pair<Chain5<T>,Chain5<T>>;
type Chain7<T> = Pair<Chain6<T>,Chain6<T>>;
type Chain8<T> = Pair<Chain7<T>,Chain7<T>>;
type Chain9<T> = Pair<Chain8<T>,Chain8<T>>;
type Chain10<T> = Pair<Chain9<T>,Chain9<T>>;
type Chain11<T> = Pair<Chain10<T>,Chain10<T>>;
type Chain12<T> = Pair<Chain11<T>,Chain11<T>>;
type Chain13<T> = Pair<Chain12<T>,Chain12<T>>;
type Chain14<T> = Pair<Chain13<T>,Chain13<T>>;
type Chain15<T> = Pair<Chain14<T>,Chain14<T>>;
type Chain16<T> = Pair<Chain15<T>,Chain15<T>>;
type Chain17<T> = Pair<Chain16<T>,Chain16<T>>;
type Chain18<T> = Pair<Chain17<T>,Chain17<T>>;
type Chain19<T> = Pair<Chain18<T>,Chain18<T>>;
type Chain20<T> = Pair<Chain19<T>,Chain19<T>>;
type Chain21<T> = Pair<Chain20<T>,Chain20<T>>;
type Chain22<T> = Pair<Chain21<T>,Chain21<T>>;
type Chain23<T> = Pair<Chain22<T>,Chain22<T>>;
type Chain24<T> = Pair<Chain23<T>,Chain23<T>>;
type Chain25<T> = Pair<Chain24<T>,Chain24<T>>;
type Chain26<T> = Pair<Chain25<T>,Chain25<T>>;
type Chain27<T> = Pair<Chain26<T>,Chain26<T>>;
type Chain28<T> = Pair<Chain27<T>,Chain27<T>>;
type Chain29<T> = Pair<Chain28<T>,Chain28<T>>;
type Chain30<T> = Pair<Chain29<T>,Chain29<T>>;
type Chain31<T> = Pair<Chain30<T>,Chain30<T>>;
type Chain32<T> = Pair<Chain31<T>,Chain31<T>>;
type Chain33<T> = Pair<Chain32<T>,Chain32<T>>;
type Chain34<T> = Pair<Chain33<T>,Chain33<T>>;
type Chain35<T> = Pair<Chain34<T>,Chain34<T>>;
function label(value: Chain35<int32>|Chain34<int32>): boolean {
  return is<Chain35<_>>(value);
}
export function run(n: int32): int32 {
  if (n > 0) {
    let x = new Pair<Chain34<int32>, Chain34<int32>>();
    if (label(x)) { return n + 10; }
    return n + 20;
  }
  let y = new Pair<Chain33<int32>, Chain33<int32>>();
  if (label(y)) { return n + 30; }
  return n + 40;
}