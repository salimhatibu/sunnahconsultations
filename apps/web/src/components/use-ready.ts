import { useSyncExternalStore } from "react"
const never = () => () => {}
/** False until the page can handle clicks itself. A form sent before that would skip its checks. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false)
