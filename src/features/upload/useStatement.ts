/* State of the app: what was loaded, what is saved about the user, and the load status. */
import { useEffect, useMemo, useReducer } from "react";
import { applyConcepts } from "../../domain/concepts.ts";
import { setConcept, setReview } from "../../domain/marks.ts";
import { savedTemplates } from "../../domain/templateView.ts";
import { update, type Repository } from "../../storage/repository.ts";
import type { BaseConcept, Oper, ReviewState, Statement, Template, UserData } from "../../types.ts";
import { loadStatement, type AskAliases, type Loaded } from "./loadStatement.ts";

interface State {
  /* null with no PDF loaded. */
  statement: Statement | null;
  /* Those of the PDF, or the saved ones with no PDF; null until saved data is first read. */
  templates: Template[] | null;
  user: UserData | null;
  status: string;
  error: string;
  canDownload: boolean;
}

type Action =
  | { type: "saved"; user: UserData }
  | { type: "reset"; user: UserData }
  | { type: "start"; status: string }
  | { type: "status"; status: string }
  | { type: "loaded"; loaded: Loaded }
  | { type: "failed"; error: string }
  | { type: "error"; error: string }
  | { type: "user"; user: UserData };

const INITIAL: State = { statement: null, templates: null, user: null, status: "", error: "", canDownload: false };

function reducer(state: State, a: Action): State {
  switch (a.type) {
    /* First read of saved data; a PDF loaded in the meantime wins. */
    case "saved":
      return state.statement ? state : { ...state, user: a.user, templates: savedTemplates(a.user) };
    case "reset":
      return { ...state, statement: null, user: a.user, templates: savedTemplates(a.user), error: "", canDownload: false };
    case "start": return { ...state, status: a.status, error: "", canDownload: false };
    case "status": return { ...state, status: a.status };
    case "loaded": return { ...state, ...a.loaded, status: "", canDownload: true };
    case "failed": return { ...state, status: "", error: a.error };
    case "error": return { ...state, error: a.error };
    case "user": return { ...state, user: a.user };
  }
}

export function errorMessage(e: unknown) {
  return String(e && (e as Error).message ? (e as Error).message : e);
}

export function useStatement(repo: Repository, askAliases: AskAliases) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const { statement, templates, user } = state;

  /* Only reads, so running twice under StrictMode is harmless. */
  useEffect(function () {
    repo.load().then((u) => dispatch({ type: "saved", user: u }));
  }, [repo]);

  /* The statement with the chosen concepts: what the summary shows and the Excel gets. */
  const data = useMemo(function () {
    if (!statement || !templates || !user) return null;
    return { ...statement, rows: applyConcepts(statement.rows, templates, user.reviews, user.concepts) };
  }, [statement, templates, user]);

  async function load(file: File | undefined) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      dispatch({ type: "error", error: "Ese archivo no es un PDF." });
      return;
    }
    dispatch({ type: "start", status: "Leyendo " + file.name + "…" });
    try {
      const loaded = await loadStatement(file, repo, askAliases, (s) => dispatch({ type: "status", status: s }));
      dispatch({ type: "loaded", loaded: loaded });
    } catch (e) {
      dispatch({ type: "failed", error: "No se pudo procesar el PDF: " + errorMessage(e) });
    }
  }

  async function reset() {
    dispatch({ type: "reset", user: await repo.load() });
  }

  async function review(key: string, status: ReviewState | "") {
    dispatch({ type: "user", user: await update(repo, (d) => setReview(d, key, status)) });
  }

  async function chooseConcept(key: string, oper: Oper, concept: BaseConcept | "") {
    dispatch({ type: "user", user: await update(repo, (d) => setConcept(d, key, oper, concept)) });
  }

  function setError(error: string) { dispatch({ type: "error", error: error }); }

  return { ...state, data, load, reset, review, chooseConcept, setError };
}
