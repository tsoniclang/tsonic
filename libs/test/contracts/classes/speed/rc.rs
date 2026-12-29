use std::rc::Rc;

pub fn sample(n: u32) -> u32 {
    let root = Rc::new(1u32);
    let mut sum = 0u32;
    for i in 1..=n {
        let alias = Rc::clone(&root);
        let weak = Rc::downgrade(&alias);
        let held = weak.upgrade().unwrap();
        sum += *held * i;
    }
    sum
}
