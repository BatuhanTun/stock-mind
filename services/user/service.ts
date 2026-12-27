import Ajv, { Schema } from 'ajv';
import IdGenerator from '@rps/idgen';
import Repository from '@rps/repository';
import bcrypt from 'bcryptjs';
import { JwtService } from '@rps/auth';

import { AuthTokens, LoginCredentials, PasswordChange, PutUser, RefreshTokenInput, User, UserPage } from './types';
import {
  LoginSchema,
  PasswordChangeSchema,
  ProfileSchema,
  PutUserSchema,
  RefreshTokenSchema,
  UserSchema,
} from './schemas';
import { RefreshTokenService } from './refresh-token-service';
import { USER_TABLE } from './config';

const ACCESS_TOKEN_LIFETIME_SECONDS = 60 * 60;

export class PasswordChangeError extends Error {
  constructor(readonly code: 'INVALID_CURRENT_PASSWORD' | 'PASSWORD_UNCHANGED' | 'PASSWORD_CONFLICT') {
    super(code);
  }
}

export class UserService {
  private idGen: IdGenerator;
  private ajv: Ajv;

  constructor(
    private readonly userStorage: Repository<string, Omit<User, 'id'>>,
    private readonly jwtService: JwtService,
    private readonly refreshTokenService: RefreshTokenService
  ) {
    this.idGen = IdGenerator.create();
    this.ajv = new Ajv();
  }

  async login(credentials: LoginCredentials): Promise<
    AuthTokens & {
      user: Omit<User, 'password'>;
    }
  > {
    UserService.validate<LoginCredentials>(LoginSchema, credentials, this.ajv);

    let exclusiveStartKey: Record<string, unknown> | undefined;
    let user: User | undefined;

    do {
      const result = await this.userStorage.scan({
        TableName: USER_TABLE,
        FilterExpression: 'email = :email',
        ExpressionAttributeValues: { ':email': credentials.email },
        ExclusiveStartKey: exclusiveStartKey,
      });
      user = result.Items?.[0] as User | undefined;
      exclusiveStartKey = result.LastEvaluatedKey;
    } while (!user && exclusiveStartKey);

    if (!user || !bcrypt.compareSync(credentials.password, user.password)) {
      throw new Error('Invalid email or password');
    }

    const { password, ...userWithoutPassword } = user;
    const refreshToken = await this.refreshTokenService.create(userWithoutPassword.id);
    return {
      ...this.createTokenResponse(userWithoutPassword, refreshToken),
      user: userWithoutPassword,
    };
  }

  async refresh(input: RefreshTokenInput): Promise<AuthTokens> {
    UserService.validate<RefreshTokenInput>(RefreshTokenSchema, input, this.ajv);

    const rotatedToken = await this.refreshTokenService.rotate(input.refreshToken);
    const storedUser = await this.userStorage.get(rotatedToken.userId);
    const { password, ...userData } = storedUser;
    const user = { id: rotatedToken.userId, ...userData };

    return this.createTokenResponse(user, rotatedToken.refreshToken);
  }

  async logout(input: RefreshTokenInput, userId: string): Promise<void> {
    UserService.validate<RefreshTokenInput>(RefreshTokenSchema, input, this.ajv);
    await this.refreshTokenService.revoke(input.refreshToken, userId);
  }

  static validate<T>(schema: Schema, body: Partial<T>, ajv: Ajv): void {
    const validate = ajv.compile(schema);
    const valid = validate(body);
    if (!valid && validate.errors) throw new Error(`Validation error: ${ajv.errorsText(validate.errors)}`);
  }

  async getUserById(userId: string): Promise<Omit<User, 'password'> | null> {
    const user = await this.userStorage.get(userId);
    if (!user) throw new Error(`User with id ${userId} not found`);

    const { password, ...userData } = user;
    const userWithoutPassword = { id: userId, ...userData };

    return userWithoutPassword;
  }

  async getAllUsers(): Promise<Omit<User, 'password'>[]> {
    const users: Omit<User, 'password'>[] = [];
    let cursor: string | null = null;

    do {
      const page = await this.getUsersPage(1000, cursor ?? undefined);
      users.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);

    return users;
  }

  async getUsersPage(limit: number, cursor?: string): Promise<UserPage> {
    const users: Omit<User, 'password'>[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;
    if (cursor !== undefined) {
      const id = Buffer.from(cursor, 'base64url').toString('utf8');
      if (!id || Buffer.byteLength(id) > 2048 || Buffer.from(id).toString('base64url') !== cursor) {
        throw new Error('Validation error: Invalid user cursor');
      }
      exclusiveStartKey = { id };
    }

    do {
      const result = await this.userStorage.scan({
        TableName: USER_TABLE,
        ProjectionExpression: '#id, #email, #username',
        ExpressionAttributeNames: { '#id': 'id', '#email': 'email', '#username': 'username' },
        Limit: limit + 1 - users.length,
        ExclusiveStartKey: exclusiveStartKey,
      });
      for (const { id, email, username } of (result.Items ?? []) as UserPage['items']) {
        users.push({ id, email, username });
      }
      exclusiveStartKey = result.LastEvaluatedKey;
    } while (exclusiveStartKey && users.length <= limit);

    const items = users.slice(0, limit);
    const nextCursor = users.length > limit ? Buffer.from(items[items.length - 1].id).toString('base64url') : null;
    return { items, nextCursor };
  }

  async createUser(userData: Omit<User, 'id'>): Promise<Omit<User, 'password'>> {
    UserService.validate<User>({ ...UserSchema, required: ['username', 'email', 'password'] }, userData, this.ajv);

    const userId = this.idGen.generate().toString('hex');
    const hashedPassword = bcrypt.hashSync(userData.password, 10);

    const createdUser = await this.userStorage.put({ ...userData, password: hashedPassword }, userId);
    const { password, ...userWithoutPassword } = createdUser;

    return {
      ...userWithoutPassword,
      id: userId,
    };
  }

  async updateUser(userId: string, userData: PutUser): Promise<Omit<User, 'password'>> {
    UserService.validate<PutUser>(PutUserSchema, userData, this.ajv);
    return this.partialUpdateUser(userId, userData);
  }

  async updateProfile(userId: string, input: Pick<User, 'username'>): Promise<Omit<User, 'password'>> {
    UserService.validate<Pick<User, 'username'>>(ProfileSchema, input, this.ajv);
    return this.partialUpdateUser(userId, { username: input.username.trim() });
  }

  async changePassword(userId: string, input: PasswordChange): Promise<void> {
    UserService.validate<PasswordChange>(PasswordChangeSchema, input, this.ajv);
    await this.updatePassword(userId, input, {});
  }

  async partialUpdateUser(userId: string, userData: Partial<PutUser>): Promise<Omit<User, 'password'>> {
    UserService.validate<PutUser>({ ...PutUserSchema, required: [] }, userData, this.ajv);

    const { username, email, oldPassword, newPassword } = userData;
    const fields = {
      ...(username === undefined ? {} : { username }),
      ...(email === undefined ? {} : { email }),
    };
    const updatedUser =
      oldPassword !== undefined && newPassword !== undefined
        ? await this.updatePassword(userId, { oldPassword, newPassword }, fields)
        : await this.userStorage.patch(userId, fields);
    const { password, ...userWithoutPassword } = updatedUser;

    return { ...userWithoutPassword, id: userId };
  }

  private async updatePassword(
    userId: string,
    { oldPassword, newPassword }: PasswordChange,
    fields: Partial<Pick<User, 'email' | 'username'>>
  ): Promise<Omit<User, 'id'>> {
    if (bcrypt.truncates(newPassword)) throw new Error('Validation error: Password exceeds 72 bytes');
    const existingUser = await this.userStorage.get(userId);
    if (!(await bcrypt.compare(oldPassword, existingUser.password))) {
      throw new PasswordChangeError('INVALID_CURRENT_PASSWORD');
    }
    if (await bcrypt.compare(newPassword, existingUser.password)) {
      throw new PasswordChangeError('PASSWORD_UNCHANGED');
    }
    const password = await bcrypt.hash(newPassword, 10);
    await this.refreshTokenService.revokeAllForUser(userId);
    try {
      return await this.userStorage.patch(userId, { ...fields, password }, { password: existingUser.password });
    } catch (error) {
      if (error instanceof Error && error.name === 'ConditionalCheckFailedException') {
        throw new PasswordChangeError('PASSWORD_CONFLICT');
      }
      throw error;
    }
  }

  async deleteUser(userId: string): Promise<void> {
    await this.refreshTokenService.revokeAllForUser(userId);
    await this.userStorage.delete(userId);
  }

  private createTokenResponse(user: Omit<User, 'password'>, refreshToken: string): AuthTokens {
    return {
      accessToken: this.jwtService.sign(user),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_LIFETIME_SECONDS,
      refreshExpiresIn: RefreshTokenService.lifetimeSeconds,
    };
  }
}
