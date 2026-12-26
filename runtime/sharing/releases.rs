// Invoked only at a release selected by Program. These implementations never
// run from Drop. Rust still owns the storage left after each explicit release.
pub trait Release {
    fn release(self);
}

impl<T: Release> Release for Option<T> {
    fn release(self) {
        if let Some(item) = self { item.release(); }
    }
}

impl<T: Release> Release for Vec<T> {
    fn release(mut self) { crate::list::clear_releasing(&mut self); }
}

impl<T: Release, const N: usize> Release for [T; N] {
    fn release(self) {
        for item in self.into_iter().rev() { item.release(); }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{list, map};
    use std::cell::RefCell;
    use std::rc::Rc;

    struct Log(u32, Rc<RefCell<Vec<u32>>>);

    impl Release for Log {
        fn release(self) { self.1.borrow_mut().push(self.0); }
    }

    #[test]
    fn release_nested_owners_once_in_reverse_order() {
        let seen = Rc::new(RefCell::new(Vec::new()));
        let log = |n| Log(n, seen.clone());
        let mut items = map::new();
        map::put_releasing(&mut items, 1, Some([log(1), log(2)]));
        map::put_releasing(&mut items, 2, None);
        map::put_releasing(&mut items, 3, Some([log(3), log(4)]));
        map::put_releasing(&mut items, 1, Some([log(5), log(6)]));
        let mut list = vec![items];
        list::clear_releasing(&mut list);
        assert!(list.is_empty());
        assert_eq!(*seen.borrow(), [2, 1, 4, 3, 6, 5]);
    }
}
