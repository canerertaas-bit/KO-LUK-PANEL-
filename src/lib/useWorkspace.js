import { useEffect, useRef, useState } from "react";
import { saveDiff, subscribeWorkspace } from "./cloud";
import { db } from "./firebase";
import { emptyData, normalizeData } from "./vault";

export function useWorkspace(enabled) {
  const [data, setData] = useState(emptyData);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(false);
  const [error, setError] = useState("");
  const dataRef = useRef(emptyData());
  const queueRef = useRef(Promise.resolve());
  const writingRef = useRef(0);
  const pendingRef = useRef(null);

  useEffect(() => {
    if (!enabled || !db) {
      dataRef.current = emptyData();
      setData(emptyData());
      setReady(false);
      setLive(false);
      return undefined;
    }

    setReady(false);
    setError("");
    const unsubscribe = subscribeWorkspace(
      (next) => {
        if (writingRef.current > 0) {
          pendingRef.current = next;
          return;
        }
        dataRef.current = next;
        setData(next);
        setReady(true);
        setLive(true);
      },
      (err) => {
        setLive(false);
        setError(translateFirestoreError(err));
        setReady(true);
      },
    );
    return () => {
      setLive(false);
      unsubscribe();
    };
  }, [enabled]);

  function commit(updater) {
    const run = queueRef.current.then(async () => {
      const previous = dataRef.current;
      const next = normalizeData(typeof updater === "function" ? updater(previous) : updater);
      dataRef.current = next;
      setData(next);
      writingRef.current += 1;
      pendingRef.current = null;
      try {
        await saveDiff(previous, next);
      } catch (err) {
        if (pendingRef.current) {
          dataRef.current = pendingRef.current;
          setData(pendingRef.current);
        } else {
          dataRef.current = previous;
          setData(previous);
        }
        throw err;
      } finally {
        writingRef.current -= 1;
        if (writingRef.current === 0 && pendingRef.current) {
          dataRef.current = pendingRef.current;
          setData(pendingRef.current);
          pendingRef.current = null;
        }
      }
    });
    queueRef.current = run.catch((err) => {
      setError(translateFirestoreError(err));
    });
    return queueRef.current;
  }

  return { data, ready, live, error, commit };
}

function translateFirestoreError(err) {
  const code = String(err?.code || "");
  if (code.includes("permission-denied")) {
    return "Firestore bu girişe izin vermiyor. Kurallarda giriş yapmış kullanıcının okuma ve yazması açık olmalı.";
  }
  return err?.message || "Bulut kaydı tamamlanamadı.";
}
