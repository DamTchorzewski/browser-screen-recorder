import { useMediaQuery } from "@vueuse/core";

/** Narrower than a tablet: the studio switches to its own phone layout (PhoneStudio). */
export const PHONE_QUERY = "(max-width: 767px)";

export function usePhone() {
  return useMediaQuery(PHONE_QUERY);
}
