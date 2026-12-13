export type DomainEvent = {
  type: string;
  entity: string;
  entityId: string;
  actorId?: string;
  occurredAt: string;
  clientMutationId?: string;
};

/**
 * Realtime seam: currently a logged no-op. A future SSE/WebSocket gateway
 * subscribes here without touching services or routes.
 */
export function publish(event: DomainEvent): void {
  if (process.env.NODE_ENV !== "production") {
    console.debug("[events]", event.type, event.entity, event.entityId);
  }
}
