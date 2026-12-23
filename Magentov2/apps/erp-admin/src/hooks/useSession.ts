import { useQuery } from '@tanstack/react-query';
import { me } from '../services/rest/auth';

export function useSession() {
  return useQuery({ queryKey: ['session'], queryFn: me, retry: false, staleTime: 60_000 });
}
