/**
 * 跨标签刷新互斥：优先 Web Locks；不可用时用 BroadcastChannel 串行化。
 * 同一标签内的合并由 sharedRefresh 的共享 Promise 负责。
 * access token 只在各标签内存中，锁释放后其他标签仍须各自 refresh，但不会同时打到 /auth/refresh。
 */

const LOCK_NAME = "qa-site.auth.refresh";
const CHANNEL_NAME = "qa-site.auth.refresh";

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function supersededRetryDelay(): number {
  return 300 + Math.floor(Math.random() * 501);
}

export async function withRefreshLock<T>(work: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks?.request) {
    return navigator.locks.request(LOCK_NAME, () => work());
  }
  return withBroadcastMutex(work);
}

async function withBroadcastMutex<T>(work: () => Promise<T>): Promise<T> {
  if (typeof BroadcastChannel === "undefined") {
    return work();
  }
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const channel = new BroadcastChannel(CHANNEL_NAME);
  let holding = false;
  let releaseWaiter: (() => void) | null = null;

  const onMessage = (ev: MessageEvent) => {
    const data = ev.data as { type?: string; id?: string } | undefined;
    if (!data || data.id === id) return;
    if (data.type === "ping" && holding) {
      channel.postMessage({ type: "busy", id });
    }
    if (data.type === "released" && releaseWaiter) {
      const done = releaseWaiter;
      releaseWaiter = null;
      done();
    }
  };
  channel.addEventListener("message", onMessage);

  const isBusy = async () => {
    let busy = false;
    const onBusy = (ev: MessageEvent) => {
      const data = ev.data as { type?: string; id?: string } | undefined;
      if (data?.type === "busy" && data.id !== id) busy = true;
    };
    channel.addEventListener("message", onBusy);
    channel.postMessage({ type: "ping", id });
    await delay(50);
    channel.removeEventListener("message", onBusy);
    return busy;
  };

  try {
    while (await isBusy()) {
      await Promise.race([
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 8000);
          releaseWaiter = () => {
            clearTimeout(timer);
            resolve();
          };
        }),
      ]);
    }
    holding = true;
    channel.postMessage({ type: "busy", id });
    return await work();
  } finally {
    holding = false;
    channel.postMessage({ type: "released", id });
    channel.removeEventListener("message", onMessage);
    channel.close();
  }
}
