import { UriHttpClient } from '@/src/configs/http.config';

// Onebox delivery: Uri's Chowdeck account books the riders, and each business pays from a delivery balance it tops
// up with Uri. Money is in kobo.

export interface DeliverySettings {
  enabled: boolean;
  pickup_address?: string;
  pickup_name?: string;
  pickup_phone?: string;
  /** Riders booked by themselves once an order is paid. On unless the shop turns it off. */
  auto_book?: boolean;
  /** Minutes between the payment and the rider being booked, for packing. */
  packing_minutes?: number;
  /** What still has to be added before riders can be booked by themselves. */
  auto_missing?: string[];
}

export interface DeliveryBalance {
  balance: number;
  currency: string;
  margin_pct: number;
  history: {
    kind: 'topup' | 'charge' | 'refund' | 'adjustment';
    amount: number;
    balance_after: number;
    order_id?: string;
    created_at: string;
    /** a rider charge or refund: how that booking ended up ('failed' = Chowdeck refused it, so nothing was kept) */
    booking?: JobStatus;
  }[];
}

export type JobStatus =
  | 'booking'
  | 'preparing'
  | 'awaiting_pickup'
  | 'in_transit'
  | 'success'
  | 'rejected'
  | 'failed'
  | 'cancelled';

export interface DeliveryJob {
  id: string;
  status: JobStatus;
  price: number;
  tracking_url?: string;
  delivery_pin?: string;
  driver?: { name?: string; phone?: string };
  dropoff_address?: string;
  refunded?: number;
  failure?: string;
  needs_review?: boolean;
}

export const LIVE_JOB: JobStatus[] = ['booking', 'preparing', 'awaiting_pickup', 'in_transit'];

const http = () => UriHttpClient.getClient();

export const DeliveryService = {
  settings: async (): Promise<DeliverySettings> => (await http().get('/delivery/settings')).data,
  saveSettings: async (body: DeliverySettings): Promise<DeliverySettings> =>
    (await http().put('/delivery/settings', body)).data,
  balance: async (): Promise<DeliveryBalance> => (await http().get('/delivery/balance')).data,
  /** opens Squad's page; the balance goes up once Squad confirms */
  topUp: async (amountNgn: number): Promise<{ reference: string; checkout_url: string }> =>
    (await http().post('/delivery/topups', { amount_ngn: amountNgn })).data,
  verifyTopUp: async (reference: string): Promise<{ status: string; balance?: number }> =>
    (await http().post(`/delivery/topups/${encodeURIComponent(reference)}/verify`)).data,
  quote: async (address: string): Promise<{ price: number; currency: string }> =>
    (await http().post('/delivery/quote', { address })).data,
  /** the latest rider for this order, or null when none was ever booked */
  job: async (orderId: string): Promise<DeliveryJob | null> => {
    try {
      return (await http().get(`/delivery/orders/${orderId}`)).data;
    } catch (e) {
      if ((e as { response?: { status?: number } })?.response?.status === 404) return null;
      throw e;
    }
  },
  book: async (orderId: string): Promise<DeliveryJob> => (await http().post(`/delivery/orders/${orderId}/book`)).data,
  cancel: async (orderId: string): Promise<DeliveryJob> =>
    (await http().post(`/delivery/orders/${orderId}/cancel`, { reason: 'Cancelled by the business' })).data,
};
