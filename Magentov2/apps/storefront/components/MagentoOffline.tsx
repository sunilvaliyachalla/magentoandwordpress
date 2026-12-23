/** Shown when the storefront can't reach Magento, so pages degrade instead of crashing. */
export function MagentoOffline({ error }: { error: string }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-900">
      <p className="font-semibold">The store backend isn&apos;t reachable right now.</p>
      <p className="mt-1 text-sm">
        Check that Magento is running (Magentov2/backend: <code>bin/setup</code>) and that
        MAGENTO_GRAPHQL_URL is correct.
      </p>
      <p className="mt-2 font-mono text-xs opacity-70">{error}</p>
    </div>
  );
}
