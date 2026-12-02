import { describe, expect, it } from "vitest";
import {
  ask,
  clientWithFakeWorker,
  CRASH_MESSAGE,
  TestFailureError,
  TestGoneError,
  UNREADABLE_MESSAGE,
} from "./testing/fake-request-worker";

describe("WorkerRequestClient", () => {
  it("starts no worker before the first request", () => {
    const { workers } = clientWithFakeWorker();

    expect(workers).toHaveLength(0);
  });

  it("runs every request in one worker", async () => {
    const { client, workers } = clientWithFakeWorker();

    const first = ask(client, "a");
    const second = ask(client, "b");
    workers[0]?.answer(0, "A");
    workers[0]?.answer(1, "B");
    await Promise.all([first, second]);

    expect(workers).toHaveLength(1);
    expect(workers[0]?.requests.map((request) => request.payload)).toEqual(["a", "b"]);
  });

  it("gives each request its own id", async () => {
    const { client, workers } = clientWithFakeWorker();

    const first = ask(client, "a");
    const second = ask(client, "b");
    workers[0]?.answer(0, "A");
    workers[0]?.answer(1, "B");
    await Promise.all([first, second]);

    expect(workers[0]?.idAt(0)).not.toBe(workers[0]?.idAt(1));
  });

  it("matches replies to requests by id, whatever order they arrive in", async () => {
    const { client, workers } = clientWithFakeWorker();
    const first = ask(client, "a");
    const second = ask(client, "b");

    workers[0]?.answer(1, "B");
    workers[0]?.answer(0, "A");

    await expect(first).resolves.toBe("A");
    await expect(second).resolves.toBe("B");
  });

  it("rejects only the request whose reply is a failure", async () => {
    const { client, workers } = clientWithFakeWorker();
    const broken = ask(client, "a");
    const fine = ask(client, "b");
    const worker = workers[0];

    worker?.reply({ id: worker.idAt(0), kind: "failure", message: "cannot do it" });
    worker?.answer(1, "B");

    await expect(broken).rejects.toThrow(TestFailureError);
    await expect(broken).rejects.toThrow("cannot do it");
    await expect(fine).resolves.toBe("B");
    expect(client.gone).toBeUndefined();
  });

  it("ignores a reply for an id nobody is waiting on", async () => {
    const { client, workers } = clientWithFakeWorker();
    const waiting = ask(client, "a");
    const worker = workers[0];

    worker?.reply({ id: 999, kind: "answer", text: "stray" });
    worker?.answer(0, "A");

    await expect(waiting).resolves.toBe("A");
    expect(client.gone).toBeUndefined();
  });

  it("passes the transfer list to the worker", async () => {
    const { client, workers } = clientWithFakeWorker();
    const buffer = new ArrayBuffer(8);

    const transferring = client.request((id) => ({ id, payload: "a" }), [buffer]);
    const plain = ask(client, "b");
    workers[0]?.answer(0, "A");
    workers[0]?.answer(1, "B");
    await Promise.all([transferring, plain]);

    expect(workers[0]?.transfers).toEqual([[buffer], []]);
  });

  it("rejects every pending request with the gone error when the worker crashes", async () => {
    const { client, workers } = clientWithFakeWorker();
    const first = ask(client, "a");
    const second = ask(client, "b");

    workers[0]?.crash();

    await expect(first).rejects.toThrow(TestGoneError);
    await expect(first).rejects.toThrow(CRASH_MESSAGE);
    await expect(second).rejects.toThrow(CRASH_MESSAGE);
    expect(client.gone).toBeUndefined();
  });

  it("ends a crashed worker and serves the next request with a fresh one", async () => {
    const { client, workers } = clientWithFakeWorker();
    const before = ask(client, "a");
    workers[0]?.crash();
    await expect(before).rejects.toThrow(TestGoneError);

    const after = ask(client, "b");
    workers[1]?.answer(0, "B");

    await expect(after).resolves.toBe("B");
    expect(workers[0]?.terminated).toBe(true);
    expect(workers).toHaveLength(2);
    expect(workers[0]?.requests).toHaveLength(1);
  });

  it("ends a worker whose reply cannot be read and starts a fresh one for the next request", async () => {
    const { client, workers } = clientWithFakeWorker();
    const first = ask(client, "a");
    const second = ask(client, "b");

    workers[0]?.unreadableReply();

    await expect(first).rejects.toThrow(UNREADABLE_MESSAGE);
    await expect(second).rejects.toThrow(UNREADABLE_MESSAGE);
    expect(workers[0]?.terminated).toBe(true);
    const third = ask(client, "c");
    workers[1]?.answer(0, "C");
    await expect(third).resolves.toBe("C");
  });

  it("ignores events of a worker it has already ended", async () => {
    const { client, workers } = clientWithFakeWorker();
    const before = ask(client, "a");
    workers[0]?.crash();
    await before.catch(() => undefined);
    const after = ask(client, "b");

    workers[0]?.crash();
    workers[1]?.answer(0, "B");

    await expect(after).resolves.toBe("B");
  });

  it("is gone with the worker's own message when a reply says so", async () => {
    const { client, workers } = clientWithFakeWorker();
    const first = ask(client, "a");
    const second = ask(client, "b");
    const worker = workers[0];

    worker?.reply({ id: worker.idAt(0), kind: "gone", message: "cannot work at all" });

    await expect(first).rejects.toThrow("cannot work at all");
    await expect(second).rejects.toThrow(TestGoneError);
    await expect(ask(client, "c")).rejects.toThrow("cannot work at all");
    expect(worker?.requests).toHaveLength(2);
  });

  it("ends the worker that says it cannot work at all, and stays gone", async () => {
    const { client, workers } = clientWithFakeWorker();
    const first = ask(client, "a");
    workers[0]?.reply({ id: workers[0].idAt(0), kind: "gone", message: "cannot work at all" });
    await first.catch(() => undefined);

    expect(workers[0]?.terminated).toBe(true);
    await expect(ask(client, "b")).rejects.toThrow("cannot work at all");
    expect(workers).toHaveLength(1);
  });
});
