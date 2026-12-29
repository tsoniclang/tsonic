use std::sync::atomic::{AtomicU32, Ordering};

pub fn sample(n: u32) -> u32 {
    let word = AtomicU32::new(1);
    let mut sum = 0u32;
    for i in 1..=n {
        sum += word.fetch_add(1, Ordering::SeqCst);
    }
    sum
}
