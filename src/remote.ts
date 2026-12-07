import type { ElectronRemote } from "electron";
import electron from "electron";

/** Electron's remote module: dialogs and the hidden export window. */
export function getElectronRemote(): ElectronRemote {
  const remote = electron.remote;
  if (remote) return remote;
  return electron as unknown as ElectronRemote;
}
