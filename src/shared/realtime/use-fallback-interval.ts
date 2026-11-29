import { useDocumentVisibility } from '../hooks/use-document-visibility'

/** Reconcile mutations without a server emitter, even while the socket is connected. */
export function useFallbackInterval(milliseconds = 30_000) {
  return useDocumentVisibility() ? milliseconds : false
}
