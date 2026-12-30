use crate::native;

// Only owned foreign resources use this representation. A borrowed
// call sees the very same object. An owned call takes the field back.
#[repr(transparent)]
pub struct Native<T>(pub T);

impl<T> Native<T> {
    // A lent list of owners as the list of the foreign values.
    pub fn slice(items: &[Self]) -> &[T] {
        // SAFETY: Native<T> is transparent over T, so each element contains exactly one initialized T at offset zero.
        // The cast of the pointer of the input slice keeps its allocation and provenance, its alignment and the original
        // extent in bytes, and the pointer is not null, also for an empty slice and for a type of size zero.
        // The result is a shared slice that borrows only the input, for the same lifetime.
        // Ownership and destruction do not change.
        unsafe { std::slice::from_raw_parts(items.as_ptr().cast::<T>(), items.len()) }
    }
}

impl<T> crate::Release for Native<T> {
    #[inline]
    fn release(self) { native(|| drop(self.0)) }
}

impl<T> std::ops::Deref for Native<T> {
    type Target = T;
    fn deref(&self) -> &T { &self.0 }
}

impl<T> std::ops::DerefMut for Native<T> {
    fn deref_mut(&mut self) -> &mut T { &mut self.0 }
}

#[cfg(test)]
mod tests {
    use super::Native;
    use crate::Release;
    use std::cell::RefCell;

    struct Row<'a>(usize, &'a RefCell<Vec<usize>>);
    impl Drop for Row<'_> {
        fn drop(&mut self) { self.1.borrow_mut().push(self.0); }
    }

    #[test]
    fn release_returns_native_rows_once_in_reverse_order() {
        let ends = RefCell::new(Vec::new());
        let rows: Vec<_> = (0..5).map(|i| Native(Row(i, &ends))).collect();
        rows.release();
        assert_eq!(*ends.borrow(), [4, 3, 2, 1, 0]);
    }

    #[test]
    fn a_lent_list_keeps_its_owners() {
        for count in [0, 1, 3] {
            let ends = RefCell::new(Vec::new());
            let mut rows: Vec<_> = (0..count).map(|i| Native(Row(i, &ends))).collect();
            let view = Native::slice(&rows);
            assert_eq!(view.len(), count);
            for (row, owner) in view.iter().zip(&rows) {
                assert!(std::ptr::eq(row, &owner.0));
                assert_eq!(row.0, owner.0.0);
            }
            assert!(ends.borrow().is_empty());
            for row in &mut rows { row.0.0 += 10; }
            rows.release();
            let expected: Vec<_> = (0..count).rev().map(|i| i + 10).collect();
            assert_eq!(*ends.borrow(), expected);
        }
    }

    #[test]
    fn a_lent_list_of_values_without_a_size() {
        thread_local! { static ENDS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) }; }
        struct Mark;
        impl Drop for Mark {
            fn drop(&mut self) { ENDS.set(ENDS.get() + 1); }
        }
        let rows = [Native(Mark), Native(Mark), Native(Mark)];
        assert_eq!(Native::slice(&rows).iter().count(), 3);
        assert_eq!(Native::<Mark>::slice(&[]).len(), 0);
        assert_eq!(ENDS.get(), 0);
        rows.into_iter().for_each(Release::release);
        assert_eq!(ENDS.get(), 3);
    }

    #[test]
    fn a_lent_list_keeps_a_large_alignment() {
        #[repr(align(16))]
        struct Wide<'a>(u8, Row<'a>);
        let ends = RefCell::new(Vec::new());
        let rows: Vec<_> = (0..3u8).map(|i| Native(Wide(i, Row(i.into(), &ends)))).collect();
        for (row, owner) in Native::slice(&rows).iter().zip(&rows) {
            assert!(std::ptr::eq(row, &owner.0));
            assert_eq!(std::ptr::from_ref(row).addr() % 16, 0);
            assert_eq!(usize::from(row.0), row.1.0);
        }
        rows.release();
        assert_eq!(*ends.borrow(), [2, 1, 0]);
    }
}
