import { useEffect, useRef, useState } from "react";
import { errorMessage } from "../lib/errors";

// 저장·삭제 공통 처리: 진행 중 중복 실행 잠금(ref라 같은 틱의 연속 탭도 막음) + 실패 문구.
// 진행 중에 시트를 닫았다면 실패를 alert로 알린다.
export function useSubmit() {
  const running = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  async function run(fn: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (mounted.current) setError(errorMessage(e));
      else window.alert(errorMessage(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return { busy, error, run };
}
