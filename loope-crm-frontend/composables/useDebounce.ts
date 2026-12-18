/**
 * Returns a debounced-ref version of a reactive ref.
 * Usage: const debouncedSearch = useDebounce(search, 300)
 */
export const useDebounce = <T>(value: Ref<T>, delay = 400): Readonly<Ref<T>> => {
  const debounced = ref(value.value) as Ref<T>;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  watch(value, (newVal) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      debounced.value = newVal;
    }, delay);
  });

  return readonly(debounced) as unknown as Readonly<Ref<T>>;
};
