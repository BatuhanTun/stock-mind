import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import serverlessExpress from '@vendia/serverless-express';
import express from 'express';

type ApiHandler = (event: unknown, context: unknown) => Promise<unknown>;
let api: Promise<ApiHandler> | undefined;

async function initializeApi(): Promise<ApiHandler> {
  const secretArn = process.env.JWT_SECRET_ARN;
  if (secretArn) {
    const client = new SecretsManagerClient({});
    try {
      const secret = await client.send(new GetSecretValueCommand({ SecretId: secretArn }));
      if (!secret.SecretString) throw new Error('The JWT secret has no string value');
      process.env.JWT_SECRET = secret.SecretString;
    } finally {
      client.destroy();
    }
  }

  const [{ default: userRouter }, { default: productRouter }] = await Promise.all([
    import('../user/router'),
    import('../product/router'),
  ]);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use('/api', userRouter, productRouter);
  app.use((_request, response) => response.status(404).json({ error: 'Not found' }));
  return serverlessExpress({ app });
}

export const handler: ApiHandler = async (event, context) => {
  api ??= initializeApi().catch((error: unknown) => {
    api = undefined;
    throw error;
  });
  return (await api)(event, context);
};
