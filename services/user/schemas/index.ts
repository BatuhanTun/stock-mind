export const UserSchema = {
  type: 'object',
  properties: {
    email: { type: 'string' },
    username: { type: 'string' },
    password: { type: 'string' },
  },
  required: ['email', 'username', 'password'],
  additionalProperties: false,
};

export const PutUserSchema = {
  type: 'object',
  properties: {
    email: { type: 'string' },
    username: { type: 'string' },
    oldPassword: { type: 'string', minLength: 1 },
    newPassword: { type: 'string', minLength: 1 },
  },
  required: ['email', 'username', 'oldPassword', 'newPassword'],
  additionalProperties: false,

  allOf: [
    {
      if: {
        required: ['oldPassword'],
      },
      then: {
        required: ['newPassword'],
      },
    },
    {
      if: {
        required: ['newPassword'],
      },
      then: {
        required: ['oldPassword'],
      },
    },
  ],
};

export const ProfileSchema = {
  type: 'object',
  properties: { username: { type: 'string', minLength: 1, maxLength: 64, pattern: '\\S' } },
  required: ['username'],
  additionalProperties: false,
};

export const PasswordChangeSchema = {
  type: 'object',
  properties: {
    oldPassword: PutUserSchema.properties.oldPassword,
    newPassword: { type: 'string', minLength: 8, maxLength: 72 },
  },
  required: ['oldPassword', 'newPassword'],
  additionalProperties: false,
};

export const LoginSchema = {
  type: 'object',
  properties: {
    email: { type: 'string', minLength: 1 },
    password: { type: 'string', minLength: 1 },
  },
  required: ['email', 'password'],
  additionalProperties: false,
};

export const RefreshTokenSchema = {
  type: 'object',
  properties: {
    refreshToken: { type: 'string', minLength: 1 },
  },
  required: ['refreshToken'],
  additionalProperties: false,
};
