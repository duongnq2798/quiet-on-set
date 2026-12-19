// Keeps the camera honest when the window goes away: a reload, navigation or renderer crash
// stops the take, and quitting waits for the SDK teardown to finish.

export interface TakeControl {
  stop(): Promise<void>;
  readonly busy: boolean;
}

interface Emitter {
  on(event: string, cb: (...args: any[]) => void): unknown;
}

export function guardRenderer(webContents: Emitter, take: TakeControl): void {
  const stop = () => void take.stop();
  webContents.on('did-start-navigation', stop);
  webContents.on('render-process-gone', stop);
}

export function guardQuit(app: Emitter & { quit(): void }, take: TakeControl): void {
  let quitting = false;
  app.on('before-quit', (e: { preventDefault(): void }) => {
    if (quitting || !take.busy) return;
    e.preventDefault();
    quitting = true;
    void take.stop().finally(() => app.quit());
  });
}
