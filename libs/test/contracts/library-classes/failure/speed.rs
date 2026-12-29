use std::time::Instant;

struct Local {
    message: &'static str,
}

fn main() {
    let errors = [Local { message: "open" }, Local { message: "closed" }];
    let mut state = 0u32;
    let mut total = 0u32;
    let begin = Instant::now();
    for _ in 0..65536 {
        state = (state * 25173 + 13849) & 65535;
        let index = (state >> 15) as usize;
        if errors[index].message == "open" {
            total += 1;
        }
    }
    let elapsed = begin.elapsed().as_nanos();
    assert_eq!(total, 32768);
    println!("{elapsed} {total}");
}
