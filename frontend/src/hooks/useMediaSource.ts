import { useCallback, useEffect, useRef, useState } from "react";
import { getMediaUrl } from "../lib/api";

const MAX_REFRESH_ATTEMPTS = 2;

export function useMediaSource(mediaId: string, initialUrl: string) {
  const [url, setUrl] = useState(initialUrl);
  const [failed, setFailed] = useState(false);
  const attemptsRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    setUrl(initialUrl);
    setFailed(false);
    attemptsRef.current = 0;
  }, [initialUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadFreshUrl = useCallback(() => {
    return getMediaUrl(mediaId)
      .then((result) => {
        if (mountedRef.current) {
          setUrl(result.url);
          setFailed(false);
        }
      })
      .catch(() => {
        if (mountedRef.current) setFailed(true);
      });
  }, [mediaId]);

  const onError = useCallback(() => {
    if (attemptsRef.current >= MAX_REFRESH_ATTEMPTS) {
      setFailed(true);
      return;
    }
    attemptsRef.current += 1;
    void loadFreshUrl();
  }, [loadFreshUrl]);

  const retry = useCallback(() => {
    attemptsRef.current = 0;
    setFailed(false);
    void loadFreshUrl();
  }, [loadFreshUrl]);

  return { src: url, onError, retry, failed };
}
