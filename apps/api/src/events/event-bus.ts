import { EventEmitter } from "node:events";
import type { DomainEvent } from "./event-types.js";

/**
 * Global typed event bus for cross-module domain events.
 * The auth module's event bus forwards into this global bus.
 */
export class GlobalEventBus extends EventEmitter {
  emitDomainEvent(event: DomainEvent): void {
    super.emit("domain", event);
  }

  onDomainEvent(handler: (event: DomainEvent) => void): void {
    super.on("domain", handler);
  }
}

export const globalEventBus = new GlobalEventBus();
