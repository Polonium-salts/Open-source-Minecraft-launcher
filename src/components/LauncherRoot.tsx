import "cerlui-kit2/components/md-card";
import "cerlui-kit2/components/md-button";
import "cerlui-kit2/components/md-progress";
import "cerlui-kit2/components/md-divider";
import "cerlui-kit2/components/md-skeleton";
import React from "react";
import App from "../App";
import { getLauncherKernel } from "../core";
import { CordisProvider } from "../core/react";

const kernel = getLauncherKernel();

export function LauncherRoot() {
  return (
    <React.StrictMode>
      <CordisProvider ctx={kernel}>
        <App />
      </CordisProvider>
    </React.StrictMode>
  );
}
