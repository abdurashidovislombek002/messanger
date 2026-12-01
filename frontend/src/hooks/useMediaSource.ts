import { useCallback, useEffect, useRef, useState } from "react";
import { getMediaUrl } from "../lib/api";

const MAX_REFRESH_ATTEMPTS = 2;

export function useMediaSource(mediaId: string, initialUrl: string) {
  const [url, setUrl] = useState(initialUrl);
  const attemptsRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    setUrl(initialUrl);
    attemptsRef.current = 0;
  }, [initialUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(() => {
    if (attemptsRef.current >= MAX_REFRESH_ATTEMPTS) return;
    attemptsRef.current += 1;
    void getMediaUrl(mediaId)
      .then((result) => {
        if (mountedRef.current) setUrl(result.url);
      })
      .catch(() => undefined);
  }, [mediaId]);

  return { src: url, refresh };
}
