// The service worker as a page sees it.
class Target {
  private listeners = new Map<string, (() => void)[]>();
  addEventListener(type: string, run: () => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), run]);
  }
  emit(type: string) {
    for (const run of this.listeners.get(type) ?? []) run();
  }
}

export class Worker extends Target {
  messages: unknown[] = [];
  postMessage(message: unknown) {
    this.messages.push(message);
  }
}

class Registration extends Target {
  installing: Worker | null = null;
  waiting: Worker | null = null;
  active: Worker | null = null;
  update = jest.fn(async () => undefined);
  /** A new script was found and all its files are here. */
  install() {
    const worker = new Worker();
    this.installing = worker;
    this.emit('updatefound');
    this.installing = null;
    this.waiting = worker;
    worker.emit('statechange');
    return worker;
  }
}

export class Container extends Target {
  controller: Worker | null = null;
  registration = new Registration();
  register = jest.fn(async (_url: string, _options?: object) => this.registration);
}
