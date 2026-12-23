import type { ErpSession } from '@magentov2/shared-types';
import { http } from './http';

export const login = (username: string, password: string) =>
  http.post<ErpSession>('/auth/login', { username, password }).then((r) => r.data);

export const logout = () => http.post('/auth/logout').then(() => undefined);

export const me = () => http.get<ErpSession>('/auth/me').then((r) => r.data);
