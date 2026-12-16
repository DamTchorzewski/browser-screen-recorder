import { liveQuery } from "dexie";
import { onScopeDispose, shallowRef, watch, type Ref, type WatchSource } from "vue";

/**
 * A Dexie live query as a Vue ref: re-runs when the tables it read change (in this tab or another one).
 * `deps` re-subscribes when a route parameter changes.
 */
export function useLiveQuery<T>(
  query: () => Promise<T>,
  deps: WatchSource[] = [],
): { data: Ref<T | undefined>; loaded: Ref<boolean>; error: Ref<unknown> } {
  const data = shallowRef<T>();
  const loaded = shallowRef(false);
  const error = shallowRef<unknown>(null);
  let unsubscribe: (() => void) | undefined;

  watch(
    deps,
    () => {
      unsubscribe?.();
      loaded.value = false;
      const subscription = liveQuery(query).subscribe({
        next: (value) => {
          data.value = value;
          loaded.value = true;
        },
        error: (e: unknown) => {
          error.value = e;
          loaded.value = true;
        },
      });
      unsubscribe = () => {
        subscription.unsubscribe();
      };
    },
    { immediate: true },
  );
  onScopeDispose(() => unsubscribe?.());
  return { data, loaded, error };
}
