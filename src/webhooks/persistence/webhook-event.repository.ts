import { Injectable } from '@nestjs/common';
import { Prisma, WebhookEvent } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export type RegisterWebhookEventInput = {
  readonly providerEventId: string;
  readonly operationId: string;
  readonly eventType: string;
  readonly providerReference?: string;
  readonly payload: Prisma.InputJsonValue;
};

export type RegisterWebhookEventResult =
  | {
      readonly kind: 'created';
      readonly webhookEvent: WebhookEvent;
    }
  | {
      readonly kind: 'duplicate';
    };

@Injectable()
export class WebhookEventRepository {
  constructor(private readonly prisma: PrismaService) {}

  async register(
    input: RegisterWebhookEventInput,
  ): Promise<RegisterWebhookEventResult> {
    try {
      const webhookEvent = await this.prisma.webhookEvent.create({
        data: {
          providerEventId: input.providerEventId,
          operationId: input.operationId,
          eventType: input.eventType,
          providerReference: input.providerReference,
          payload: input.payload,
        },
      });

      return { kind: 'created', webhookEvent };
    } catch (error) {
      if (!isProviderEventIdUniqueConstraintError(error)) {
        throw error;
      }

      return { kind: 'duplicate' };
    }
  }
}

function isProviderEventIdUniqueConstraintError(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== 'P2002'
  ) {
    return false;
  }

  const target = error.meta?.target;
  const constraint = error.meta?.constraint;

  return (
    includesProviderEventId(target) ||
    includesProviderEventId(constraint) ||
    error.message.includes('providerEventId') ||
    error.message.includes('provider_event_id')
  );
}

function includesProviderEventId(value: unknown): boolean {
  if (typeof value === 'string') {
    return value === 'providerEventId' || value === 'provider_event_id';
  }

  if (!Array.isArray(value)) {
    return false;
  }

  return value.some((field) => includesProviderEventId(field));
}
