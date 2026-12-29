use std::sync::Arc;

pub fn sample(n: u32) -> u32 {
    let root = Arc::new(1u32);
    let mut sum = 0u32;
    for i in 1..=n {
        let alias = Arc::clone(&root);
        let weak = Arc::downgrade(&alias);
        let held = weak.upgrade().unwrap();
        sum += *held * i;
    }
    sum
}
