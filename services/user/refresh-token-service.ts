import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { DynamoDBDocument } from '@aws-sdk/lib-dynamodb';

const DAY_IN_SECONDS = 24 * 60 * 60;
const REFRESH_TOKEN_LIFETIME_SECONDS = 30 * DAY_IN_SECONDS;
const REFRESH_TOKEN_TTL_SECONDS = 35 * DAY_IN_SECONDS;

interface RefreshSession {
  id: string;
  userId: string;
  tokenHash: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: number;
  ttl: number;
  revokedAt?: string;
}

export class InvalidRefreshTokenError extends Error {
  constructor() {
    super('Invalid or expired refresh token');
    this.name = 'InvalidRefreshTokenError';
  }
}

export class RefreshTokenService {
  static readonly lifetimeSeconds = REFRESH_TOKEN_LIFETIME_SECONDS;

  constructor(
    private readonly ddb: DynamoDBDocument,
    private readonly tableName = 'RefreshSessions'
  ) {}

  async create(userId: string): Promise<string> {
    const sessionId = randomUUID();
    const secret = this.generateSecret();
    const now = new Date();
    const nowInSeconds = Math.floor(now.getTime() / 1000);

    const session: RefreshSession = {
      id: sessionId,
      userId,
      tokenHash: this.hash(secret),
      createdAt: now.toISOString(),
      lastUsedAt: now.toISOString(),
      expiresAt: nowInSeconds + REFRESH_TOKEN_LIFETIME_SECONDS,
      ttl: nowInSeconds + REFRESH_TOKEN_TTL_SECONDS,
    };

    await this.ddb.put({ TableName: this.tableName, Item: session });
    return this.serialize(sessionId, secret);
  }

  async rotate(refreshToken: string): Promise<{ refreshToken: string; userId: string }> {
    const { sessionId, secret } = this.parse(refreshToken);
    const result = await this.ddb.get({ TableName: this.tableName, Key: { id: sessionId } });
    const session = result.Item as RefreshSession | undefined;
    const nowInSeconds = Math.floor(Date.now() / 1000);

    if (!session || session.revokedAt || session.expiresAt <= nowInSeconds) {
      throw new InvalidRefreshTokenError();
    }

    const currentTokenHash = this.hash(secret);
    if (!this.hashesMatch(currentTokenHash, session.tokenHash)) {
      await this.revokeSession(sessionId);
      throw new InvalidRefreshTokenError();
    }

    const nextSecret = this.generateSecret();
    const nextTokenHash = this.hash(nextSecret);
    const lastUsedAt = new Date().toISOString();

    try {
      await this.ddb.update({
        TableName: this.tableName,
        Key: { id: sessionId },
        UpdateExpression: 'SET tokenHash = :nextTokenHash, lastUsedAt = :lastUsedAt',
        ConditionExpression: 'tokenHash = :currentTokenHash AND attribute_not_exists(revokedAt) AND expiresAt > :now',
        ExpressionAttributeValues: {
          ':nextTokenHash': nextTokenHash,
          ':lastUsedAt': lastUsedAt,
          ':currentTokenHash': currentTokenHash,
          ':now': nowInSeconds,
        },
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        await this.revokeSession(sessionId);
        throw new InvalidRefreshTokenError();
      }
      throw error;
    }

    return {
      refreshToken: this.serialize(sessionId, nextSecret),
      userId: session.userId,
    };
  }

  async revoke(refreshToken: string, userId: string): Promise<void> {
    const { sessionId, secret } = this.parse(refreshToken);
    const result = await this.ddb.get({ TableName: this.tableName, Key: { id: sessionId } });
    const session = result.Item as RefreshSession | undefined;

    if (
      !session ||
      session.revokedAt ||
      session.userId !== userId ||
      !this.hashesMatch(this.hash(secret), session.tokenHash)
    ) {
      throw new InvalidRefreshTokenError();
    }
    await this.revokeSession(sessionId);
  }

  async revokeAllForUser(userId: string): Promise<void> {
    let exclusiveStartKey: Record<string, unknown> | undefined;

    do {
      const result = await this.ddb.scan({
        TableName: this.tableName,
        FilterExpression: 'userId = :userId',
        ExpressionAttributeValues: { ':userId': userId },
        ProjectionExpression: 'id',
        ExclusiveStartKey: exclusiveStartKey,
      });

      await Promise.all((result.Items || []).map((item) => this.revokeSession(item.id as string)));
      exclusiveStartKey = result.LastEvaluatedKey;
    } while (exclusiveStartKey);
  }

  private async revokeSession(sessionId: string): Promise<void> {
    await this.ddb.update({
      TableName: this.tableName,
      Key: { id: sessionId },
      UpdateExpression: 'SET revokedAt = :revokedAt',
      ExpressionAttributeValues: { ':revokedAt': new Date().toISOString() },
    });
  }

  private generateSecret(): string {
    return randomBytes(32).toString('base64url');
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private hashesMatch(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left, 'hex');
    const rightBuffer = Buffer.from(right, 'hex');
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
  }

  private serialize(sessionId: string, secret: string): string {
    return `${sessionId}.${secret}`;
  }

  private parse(refreshToken: string): { sessionId: string; secret: string } {
    const [sessionId, secret, extra] = refreshToken.split('.');
    if (!sessionId || !secret || extra) throw new InvalidRefreshTokenError();
    return { sessionId, secret };
  }
}
