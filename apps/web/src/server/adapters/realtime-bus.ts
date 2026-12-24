import { EventEmitter } from 'node:events';
import type {
  RealtimeBus,
  RealtimeEvent,
  RealtimeEventInput,
  RealtimeListener,
} from './types';

/**
 * In-process EventEmitter-backed realtime bus partitioned by doctorId for SSE streaming.
 */
export class SseRealtimeBus implements RealtimeBus {
  private readonly emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  private channelFor(doctorId: string): string {
    return `doctor:${doctorId}`;
  }

  publish(doctorId: string, event: RealtimeEventInput): void {
    const normalized: RealtimeEvent = {
      type: event.type,
      doctorId: event.doctorId ?? doctorId,
      sessionId: event.sessionId,
      chamberId: event.chamberId,
      payload: event.payload,
      at: event.at ?? new Date().toISOString(),
    };
    this.emitter.emit(this.channelFor(doctorId), normalized);
  }

  subscribe(doctorId: string, listener: RealtimeListener): () => void {
    const channel = this.channelFor(doctorId);
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }
}
