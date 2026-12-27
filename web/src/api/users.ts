import { createAuthenticatedRequest } from './client';

export interface User {
  id: string;
  email: string;
  username: string;
}

export interface CreateUserInput {
  email: string;
  username: string;
  password: string;
}

export type UpdateUserInput = Pick<User, 'email' | 'username'>;

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';
const request = createAuthenticatedRequest(apiBaseUrl, 'User request failed.');

export const updateProfile = (username: string) =>
  request<User>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify({ username }),
  });

export const changePassword = (input: ChangePasswordInput) =>
  request<void>('/auth/password', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });

export const getUsers = ({ cursor, signal }: { cursor?: string; signal?: AbortSignal } = {}) => {
  const query = new URLSearchParams({ limit: '12' });
  if (cursor) query.set('cursor', cursor);
  return request<{ items: User[]; nextCursor: string | null }>(`/users?${query}`, { signal });
};

export const createUser = (user: CreateUserInput) =>
  request<User>('/users', {
    method: 'POST',
    body: JSON.stringify(user),
  });

export const updateUser = (id: string, user: UpdateUserInput) =>
  request<User>(`/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(user),
  });

export const deleteUser = (id: string) =>
  request<void>(`/users/${id}`, {
    method: 'DELETE',
  });
