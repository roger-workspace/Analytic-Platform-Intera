"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function Refresh({ pending }: { pending: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const interval = window.setInterval(refresh, pending ? 30000 : 300000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, pending]);
  return null;
}
