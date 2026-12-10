"use client";

import { useEffect } from "react";
import { isStaleDeployError, reloadForNewDeploy } from "@/lib/stale-deploy";

/**
 * Safety net for every page: if any Server Action call fails because this tab
 * is running an older deploy, reload to get the new version.
 */
export default function StaleDeployGuard() {
  useEffect(() => {
    const onRejection = (e: PromiseRejectionEvent) => {
      if (!isStaleDeployError(e.reason)) return;
      e.preventDefault();
      reloadForNewDeploy();
    };
    window.addEventListener("unhandledrejection", onRejection);
    return () => window.removeEventListener("unhandledrejection", onRejection);
  }, []);

  return null;
}
