type InstallEvent = Event & { prompt: () => Promise<unknown> };

let pending: InstallEvent | undefined;
const listeners = new Set<() => void>();
const set = (e?: InstallEvent) => {
  pending = e;
  listeners.forEach((f) => f());
};

// Le navigateur n'envoie cet événement qu'une fois, sur la première page ouverte : chargé par la mise en page.
if (typeof window !== "undefined") {
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    set(e as InstallEvent);
  });
  addEventListener("appinstalled", () => set());
}

export const canInstall = () => !!pending;
export const onInstallChange = (f: () => void) => {
  listeners.add(f);
  return () => { listeners.delete(f); };
};
export async function install() {
  await pending?.prompt();
  set();
}
