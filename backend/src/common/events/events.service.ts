import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Observable, Subject, filter, map, merge, takeUntil, timer } from 'rxjs';

export interface OrderRealtimeEvent {
  type: 'order_updated';
  orderId: string;
  userId: string | null;
  status: string;
  timestamp: string;
}

export interface SseMessageEvent {
  type?: string;
  data: Record<string, unknown>;
}

const SSE_HEARTBEAT_MS = 25_000;
const SSE_MAX_LIFETIME_MS = 15 * 60 * 1000; // 15 minutes (matches access token TTL)

@Injectable()
export class EventsService implements OnModuleDestroy {
  private readonly orderEvents$ = new Subject<OrderRealtimeEvent>();
  private readonly destroy$ = new Subject<void>();
  private readonly disconnectUser$ = new Subject<string>();

  onModuleDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    this.disconnectUser$.complete();
    this.orderEvents$.complete();
  }

  disconnectUser(userId: string): void {
    if (!userId) return;
    this.disconnectUser$.next(userId);
  }

  emitOrderUpdate(orderId: string, userId: string | null, status: string): void {
    this.orderEvents$.next({
      type: 'order_updated',
      orderId,
      userId,
      status,
      timestamp: new Date().toISOString(),
    });
  }

  streamForUser(userId: string): Observable<SseMessageEvent> {
    const updates$ = this.orderEvents$.pipe(
      filter((ev) => ev.userId === userId),
      map((ev) => ({ type: ev.type, data: { ...ev } })),
    );
    const heartbeat$ = timer(0, SSE_HEARTBEAT_MS).pipe(
      map(() => ({ type: 'ping', data: { ts: Date.now() } })),
    );
    const stop$ = merge(
      this.destroy$,
      timer(SSE_MAX_LIFETIME_MS),
      this.disconnectUser$.pipe(filter((id) => id === userId)),
    );
    return merge(updates$, heartbeat$).pipe(takeUntil(stop$));
  }

  streamForAdmin(userId?: string): Observable<SseMessageEvent> {
    const updates$ = this.orderEvents$.pipe(
      map((ev) => ({ type: ev.type, data: { ...ev } })),
    );
    const heartbeat$ = timer(0, SSE_HEARTBEAT_MS).pipe(
      map(() => ({ type: 'ping', data: { ts: Date.now() } })),
    );
    const stop$ = merge(
      this.destroy$,
      timer(SSE_MAX_LIFETIME_MS),
      ...(userId ? [this.disconnectUser$.pipe(filter((id) => id === userId))] : []),
    );
    return merge(updates$, heartbeat$).pipe(takeUntil(stop$));
  }
}
