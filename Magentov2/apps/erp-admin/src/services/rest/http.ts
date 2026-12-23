import axios, { AxiosError } from 'axios';

/**
 * Every call goes to the BFF (/bff/...), never straight to Magento.
 * The BFF adds the admin token on the server side.
 */
export const http = axios.create({
  baseURL: '/bff',
  withCredentials: true,
  headers: { 'X-Requested-With': 'magentov2-erp' },
});

export const api = axios.create({
  baseURL: '/bff/api',
  withCredentials: true,
  headers: { 'X-Requested-With': 'magentov2-erp' },
});

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    if (error.response?.status === 401 && window.location.pathname !== '/login') {
      window.location.assign('/login');
    }
    return Promise.reject(error);
  },
);

/** Readable message from a Magento/BFF error response. */
export function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as { message?: string; parameters?: Record<string, string> | string[] } | undefined;
    if (data?.message) {
      // Magento uses %1, %fieldName placeholders filled from `parameters`.
      let msg = data.message;
      const params = data.parameters;
      if (Array.isArray(params)) params.forEach((p, i) => (msg = msg.replace(`%${i + 1}`, p)));
      else if (params) Object.entries(params).forEach(([k, v]) => (msg = msg.replace(`%${k}`, v)));
      return msg;
    }
    return error.message;
  }
  return error instanceof Error ? error.message : String(error);
}
