import { useCallback, useEffect, useRef } from "react";
import { useGoogleReCaptcha } from "react-google-recaptcha-v3";

const TIMEOUT_MS = 10000;

const blocked = () =>
  new Error(
    "The security check could not load. Turn off your ad blocker or privacy extension, then refresh the page."
  );

// Returns a function that fetches a fresh reCAPTCHA token at submit time,
// waiting for Google's script if it is still loading.
export default function useCaptcha() {
  const { executeRecaptcha } = useGoogleReCaptcha();

  // executeRecaptcha stays undefined until the script loads; the ref lets a
  // submit that is already waiting see it arrive.
  const execute = useRef(executeRecaptcha);
  useEffect(() => {
    execute.current = executeRecaptcha;
  }, [executeRecaptcha]);

  return useCallback(async (action) => {
    const deadline = Date.now() + TIMEOUT_MS;
    while (!execute.current) {
      if (Date.now() > deadline) throw blocked();
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    let timer;
    try {
      const token = await Promise.race([
        execute.current(action),
        new Promise((_, reject) => {
          timer = setTimeout(reject, TIMEOUT_MS);
        }),
      ]);
      if (!token) throw blocked();
      return token;
    } catch (err) {
      throw blocked();
    } finally {
      clearTimeout(timer);
    }
  }, []);
}
