import { redirect } from 'next/navigation';
import { formatMoney, formatDate } from '@magentov2/shared-utils';
import { logout } from '@/app/actions/auth';
import { MagentoOffline } from '@/components/MagentoOffline';
import { getCustomer } from '@/lib/magento';
import { getCustomerToken } from '@/lib/session';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const token = await getCustomerToken();
  if (!token) redirect('/account/login');
  const { ok, data: customer, error } = await getCustomer(token);
  if (!ok) return <MagentoOffline error={error} />;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Hello, {customer.firstname}</h1>
        <form action={logout}>
          <button className="text-sm underline">Sign out</button>
        </form>
      </div>
      <p className="text-neutral-600">{customer.email}</p>
      <h2 className="text-xl font-semibold">Recent orders</h2>
      {customer.orders.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <table className="w-full rounded-xl border bg-white text-left text-sm">
          <thead>
            <tr className="border-b">
              <th className="p-3">Order</th>
              <th className="p-3">Date</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {customer.orders.map((o) => (
              <tr key={o.number} className="border-b last:border-0">
                <td className="p-3">#{o.number}</td>
                <td className="p-3">{formatDate(o.date)}</td>
                <td className="p-3">{o.status}</td>
                <td className="p-3 text-right">{formatMoney(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
