export function envSeconds(name: string, dflt: number): number {
  const value = Number(process.env[name] || dflt);
  return Number.isFinite(value) && value > 0 ? value : dflt;
}

export const deliveryTimeoutSeconds = () =>
  envSeconds("NOTIFY_DELIVERY_TIMEOUT_SECONDS", 600);

export const minimumDeliveryWindowSeconds = () =>
  Math.min(
    deliveryTimeoutSeconds() + 60,
    envSeconds("NOTIFY_MIN_SUBMIT_WINDOW_SECONDS", 300),
  );

export class DeliveryTimeoutError extends Error {}

export async function withTimeout<T>(
  work: Promise<T>,
  seconds: number,
  controller?: AbortController,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller?.abort();
      reject(new DeliveryTimeoutError(`timed out after ${seconds}s`));
    }, seconds * 1000);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
