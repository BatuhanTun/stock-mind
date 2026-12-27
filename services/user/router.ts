import { Router } from 'express';
import { DynamoDBDocument } from '@aws-sdk/lib-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';

import { DynamoDBRepository } from '@rps/repository/dynamodb-repository';

import { UserService } from './service';
import { UserController } from './controller';
import { User } from './types';
import { createAuthenticateMiddleware, JwtService } from '@rps/auth';
import { RefreshTokenService } from './refresh-token-service';
import { USER_TABLE } from './config';

const router = Router();

// DynamoDB Client
const client = new DynamoDBClient({});
const ddb = DynamoDBDocument.from(client);

// Repository instance
const userRepository = new DynamoDBRepository<string, Omit<User, 'id'>>(ddb, USER_TABLE);

// Service + Controller instance
const jwtService = new JwtService(process.env.JWT_SECRET || '', '1h');
const authenticate = createAuthenticateMiddleware(jwtService);
const refreshTokenService = new RefreshTokenService(ddb, process.env.REFRESH_TOKEN_TABLE || 'RefreshSessions');
const userService = new UserService(userRepository, jwtService, refreshTokenService);
const userController = new UserController(userService);

// Routes
router.post('/auth/login', userController.login);
router.post('/auth/refresh', userController.refresh);
router.post('/auth/logout', authenticate, userController.logout);
router.patch('/auth/profile', authenticate, userController.updateProfile);
router.patch('/auth/password', authenticate, userController.changePassword);
router.post('/users', authenticate, userController.createUser);
router.get('/users', authenticate, userController.getUsers);
router.get('/users/:id', authenticate, userController.getUserById);
router.put('/users/:id', authenticate, userController.updateUser);
router.patch('/users/:id', authenticate, userController.partialUpdateUser);
router.delete('/users/:id', authenticate, userController.deleteUser);

export default router;
