import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { CommunicationChannel } from '../../dto/test-send.dto';
import {
  ChannelProvider,
  ProviderSendInput,
  ProviderSendResult,
} from '../types';
import { ProviderConfigError, ProviderTemporaryError } from '../errors';

@Injectable()
export class FcmPushProvider implements ChannelProvider {
  channel = CommunicationChannel.push;

  private readonly logger = new Logger(FcmPushProvider.name);
  private readonly projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  private readonly clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  private readonly privateKey = process.env.FIREBASE_PRIVATE_KEY
    ?.replace(/\\n/g, '\n')
    .trim();

  private readonly isConfigured = Boolean(
    this.projectId && this.clientEmail && this.privateKey,
  );

  constructor() {
    if (!this.isConfigured) {
      this.logger.warn(
        'FCM credentials are missing. Push notifications will use fallback behavior when enabled.',
      );
      return;
    }

    if (admin.apps.length > 0) {
      return;
    }

    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: this.projectId,
        clientEmail: this.clientEmail,
        privateKey: this.privateKey,
      }),
    });
  }

  async send(input: ProviderSendInput): Promise<ProviderSendResult> {
    if (!this.isConfigured) {
      throw new ProviderConfigError(
        'FCM provider is not configured. Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY.',
      );
    }

    try {
      const message: admin.messaging.Message = {
        token: input.to,
        notification: {
          title: input.subject ?? 'Notification',
          body: input.body ?? '',
        },
        data: input.variables
          ? Object.fromEntries(
              Object.entries(input.variables).map(([key, value]) => [
                key,
                String(value),
              ]),
            )
          : undefined,
      };

      const messageId = await admin.messaging().send(message);

      return {
        provider: 'fcm',
        providerMessageId: messageId,
        raw: { messageId },
      };
    } catch (error: any) {
      const message = String(error?.message ?? error);
      const normalizedMessage = message.toLowerCase();

      if (
        normalizedMessage.includes('permission') ||
        normalizedMessage.includes('not been enabled') ||
        normalizedMessage.includes('credential')
      ) {
        throw new ProviderConfigError(message);
      }

      if (
        normalizedMessage.includes('timeout') ||
        normalizedMessage.includes('rate') ||
        error?.status === 429
      ) {
        throw new ProviderTemporaryError(message);
      }

      throw error;
    }
  }
}
