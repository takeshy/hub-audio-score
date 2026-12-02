/** Wait for a specific worker reply, including runtime and deserialization failures. */
export function workerRequest<Reply extends { msg: string; error?: string }>(
  worker: Worker,
  data: object,
  transfer: Transferable[],
  waitFor: string,
): Promise<Reply> {
  return new Promise((resolve, reject) => {
    function cleanup() {
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onError);
    }
    function onError(event: Event) {
      cleanup();
      reject(new Error(event instanceof ErrorEvent ? event.message : "Invalid worker message"));
    }
    function onMessage(event: MessageEvent<Reply>) {
      const reply = event.data;
      if (reply.msg !== waitFor && reply.msg !== "ERROR") return;
      cleanup();
      if (reply.msg === "ERROR") reject(new Error(reply.error));
      else resolve(reply);
    }
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.addEventListener("messageerror", onError);
    try {
      worker.postMessage(data, transfer);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
