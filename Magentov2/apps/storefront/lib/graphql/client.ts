import 'server-only';

const ENDPOINT = process.env.MAGENTO_GRAPHQL_URL ?? 'http://localhost:8080/graphql';
const STORE_CODE = process.env.MAGENTO_STORE_CODE ?? 'default';

export class MagentoGraphQLError extends Error {
  constructor(
    message: string,
    public readonly category?: string,
  ) {
    super(message);
    this.name = 'MagentoGraphQLError';
  }
}

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; extensions?: { category?: string } }[];
}

export interface MagentoRequestOptions {
  variables?: Record<string, unknown>;
  /** Customer token. Requests with a token are never cached. */
  token?: string;
  /** Seconds to cache a public GET query (ISR). false = no cache. */
  revalidate?: number | false;
  tags?: string[];
}

/** Collapse whitespace so GET URLs stay short. */
function minify(query: string): string {
  return query.replace(/\s+/g, ' ').trim();
}

function headers(token?: string): HeadersInit {
  return {
    Store: STORE_CODE,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parse<T>(res: Response): Promise<T> {
  let body: GraphQLResponse<T>;
  try {
    body = (await res.json()) as GraphQLResponse<T>;
  } catch {
    throw new MagentoGraphQLError(`Magento returned HTTP ${res.status} without JSON`);
  }
  if (body.errors?.length) {
    const [first] = body.errors;
    throw new MagentoGraphQLError(first?.message ?? 'GraphQL error', first?.extensions?.category);
  }
  if (!body.data) throw new MagentoGraphQLError(`Empty GraphQL response (HTTP ${res.status})`);
  return body.data;
}

/**
 * Read-only query sent as HTTP GET so Varnish and the CDN can cache it,
 * and cached by Next.js for `revalidate` seconds.
 */
export async function magentoQuery<T>(query: string, opts: MagentoRequestOptions = {}): Promise<T> {
  const url = new URL(ENDPOINT);
  url.searchParams.set('query', minify(query));
  if (opts.variables) url.searchParams.set('variables', JSON.stringify(opts.variables));

  const cacheable = !opts.token && opts.revalidate !== false;
  const res = await fetch(url, {
    method: 'GET',
    headers: headers(opts.token),
    ...(cacheable
      ? { next: { revalidate: opts.revalidate ?? 300, tags: opts.tags } }
      : { cache: 'no-store' as const }),
  });
  return parse<T>(res);
}

/** Mutations and private queries (cart, customer) go as POST and are never cached. */
export async function magentoMutation<T>(
  query: string,
  opts: Pick<MagentoRequestOptions, 'variables' | 'token'> = {},
): Promise<T> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { ...headers(opts.token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: opts.variables ?? {} }),
    cache: 'no-store',
  });
  return parse<T>(res);
}
