/* Turns the alias dialog into a promise the load flow can await. */
import { useCallback, useRef, useState } from "react";
import type { PendingMerchant } from "../../domain/aliases.ts";
import type { AskAliases } from "../upload/loadStatement.ts";

export interface AliasRequest {
  id: number;
  pending: PendingMerchant[];
  resolve: (codes: string[] | null) => void;
}

export function useAliasDialog() {
  const [request, setRequest] = useState<AliasRequest | null>(null);
  const last = useRef(0);

  const ask = useCallback<AskAliases>(function (pending) {
    if (typeof HTMLDialogElement === "undefined" || typeof HTMLDialogElement.prototype.showModal !== "function") {
      return Promise.resolve(undefined);
    }
    return new Promise(function (resolve) {
      setRequest({
        id: ++last.current,
        pending: pending,
        resolve: function (codes) { setRequest(null); resolve(codes); }
      });
    });
  }, []);

  return { request, ask };
}
