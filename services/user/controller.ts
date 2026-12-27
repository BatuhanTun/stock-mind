import { Request, Response } from 'express';
import { AuthenticatedRequest } from '@rps/auth';
import { PasswordChangeError, UserService } from './service';
import { InvalidRefreshTokenError } from './refresh-token-service';

const getErrorStatus = (error: unknown): number => {
  if (error instanceof PasswordChangeError) return error.code === 'PASSWORD_CONFLICT' ? 409 : 400;
  return error instanceof Error && error.message.startsWith('Validation error:') ? 400 : 500;
};

const getLoginErrorStatus = (error: unknown): number => {
  if (!(error instanceof Error)) return 500;
  if (error.message.startsWith('Validation error:')) return 400;
  if (error.message === 'Invalid email or password') return 401;
  return 500;
};

const getRefreshErrorStatus = (error: unknown): number => {
  if (error instanceof InvalidRefreshTokenError) return 401;
  return getErrorStatus(error);
};

export class UserController {
  private userService: UserService;

  constructor(userService: UserService) {
    this.userService = userService;
  }

  login = async (req: Request, res: Response) => {
    try {
      const result = await this.userService.login(req.body);
      return res.status(200).json(result);
    } catch (error) {
      return res.status(getLoginErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  refresh = async (req: Request, res: Response) => {
    try {
      const tokens = await this.userService.refresh(req.body);
      return res.status(200).json(tokens);
    } catch (error) {
      return res.status(getRefreshErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  logout = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) return res.status(401).json({ error: 'Authentication is required' });
      await this.userService.logout(req.body, req.user.id);
      return res.status(204).send();
    } catch (error) {
      return res.status(getRefreshErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  updateProfile = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication is required' });

    try {
      return res.status(200).json(await this.userService.updateProfile(req.user.id, req.body));
    } catch (error) {
      return res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  changePassword = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication is required' });

    try {
      await this.userService.changePassword(req.user.id, req.body);
      return res.status(204).send();
    } catch (error) {
      return res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  getUsers = async (req: Request, res: Response) => {
    try {
      const { limit, cursor } = req.query;
      if (limit === undefined && cursor === undefined) {
        return res.status(200).json(await this.userService.getAllUsers());
      }
      const pageSize = limit ?? '12';
      if (
        typeof pageSize !== 'string' ||
        !/^\d{1,2}$/.test(pageSize) ||
        Number(pageSize) < 1 ||
        Number(pageSize) > 50
      ) {
        return res.status(400).json({ error: 'User page size must be between 1 and 50' });
      }
      if (cursor !== undefined && (typeof cursor !== 'string' || !/^[A-Za-z0-9_-]{1,2731}$/.test(cursor))) {
        return res.status(400).json({ error: 'Invalid user cursor' });
      }

      return res.status(200).json(await this.userService.getUsersPage(Number(pageSize), cursor));
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  getUserById = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid user ID' });

      const user = await this.userService.getUserById(id);
      return res.status(200).json(user);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message });
    }
  };

  createUser = async (req: Request, res: Response) => {
    try {
      const newUser = await this.userService.createUser(req.body);
      res.status(201).json(newUser);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  updateUser = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid user ID' });
      if (req.user?.id !== id) return res.status(403).json({ error: 'You can only change your own password' });

      const updatedUser = await this.userService.updateUser(id, req.body);
      return res.status(200).json(updatedUser);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  partialUpdateUser = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid user ID' });
      if (req.user?.id !== id && (req.body?.newPassword !== undefined || req.body?.oldPassword !== undefined)) {
        return res.status(403).json({ error: 'You can only change your own password' });
      }

      const updatedUser = await this.userService.partialUpdateUser(id, req.body);
      return res.status(200).json(updatedUser);
    } catch (error) {
      res.status(getErrorStatus(error)).json({ error: (error as Error).message });
    }
  };

  deleteUser = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      if (typeof id !== 'string') return res.status(400).json({ error: 'Invalid user ID' });

      await this.userService.deleteUser(id);
      res.status(204).send();
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  };
}
