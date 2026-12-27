import serverlessExpress from '@vendia/serverless-express';
import router from './router';
import express from 'express';

const app = express();

app.use(express.json());
app.use(router);

export const handler = serverlessExpress({
  app,
});
