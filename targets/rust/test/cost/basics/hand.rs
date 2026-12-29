pub fn chains(limit: i32) -> i32 {
    let mut best = 0;
    for start in 1..limit {
        let mut value = i64::from(start);
        let mut length = 0;
        while value != 1 {
            value = if value % 2 == 0 { value / 2 } else { value.wrapping_mul(3).wrapping_add(1) };
            length += 1;
        }
        best = best.max(length);
    }
    best
}

pub fn calls(n: i32) -> i32 {
    if n < 2 { n } else { calls(n - 1).wrapping_add(calls(n - 2)) }
}

pub fn divisions(count: i32, by: i32) -> Result<i32, &'static str> {
    let mut sum = 0i32;
    for i in 0..count {
        let divisor = by.wrapping_add(i & 7);
        if divisor == 0 { return Err("zero divisor"); }
        let quotient = i.wrapping_div(divisor);
        let modulus = by.wrapping_add(i & 3);
        if modulus == 0 { return Err("zero divisor"); }
        sum = sum.wrapping_add(quotient.wrapping_add(i.wrapping_rem(modulus)));
    }
    Ok(sum)
}

pub fn series(count: i32) -> f64 {
    let mut sum = 0.0;
    let mut sign = 1.0;
    for i in 0..count {
        sum += sign / (2.0 * f64::from(i) + 1.0);
        sign = -sign;
    }
    sum * 4.0
}

pub fn texts(count: i32, name: &str) -> i32 {
    let mut found = 0;
    for i in 0..count {
        if format!("{name}: {i};") != name { found += 1; }
    }
    found
}
