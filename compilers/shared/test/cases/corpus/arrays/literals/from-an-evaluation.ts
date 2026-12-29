const primes: uint32[4] = comptime(find());
function find(): uint32[4] { let found = new uint32[4](); let n: uint32 = 2; let count: uint32 = 0; while (count < 4) { if (prime(n)) { found[count] = n; count += 1; } n += 1; } return move(found); }
function prime(n: uint32): boolean { for (let i: uint32 = 2; i < n; i += 1) if (n % i === 0) return false; return true; }
export function run(): uint32 { return primes[3]; }