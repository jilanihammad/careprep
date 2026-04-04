import { EventEmitter } from "node:events";
import type { AuthEvent } from "./event-types.js";

class AuthEventBus extends EventEmitter {
  emitAuthEvent(event: AuthEvent): void {
    this.emit("auth", event);
  }

  onAuthEvent(handler: (event: AuthEvent) => void): void {
    this.on("auth", handler);
  }
}

export const authEventBus = new AuthEventBus();
