import { UriHttpClient } from '@/src/configs/http.config';

// Onebox delivery: Uri's Chowdeck account books the riders, and each business pays from a delivery balance it tops
// up with Uri. Money is in kobo.

export interface DeliverySettings {
  enabled: boolean;
  pickup_address?: string;
  pickup_name?: string;
  pickup_phone?: string;
  /** Uri books the Chowdeck rider once an order is paid. The shop's choice. */
  auto_book?: boolean;
  /** Minutes between the payment and the rider being booked, 0 (straight away) to 1,440. */
  packing_minutes?: number;
  /** Book only during the shop's opening hours (its pickup times); off books any time. */
  only_when_open?: boolean;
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

export interface Rider {
  name?: string;
  phone?: string;
  vehicle?: string;
  plate?: string;
  photo?: string;
}

export interface DeliveryJob {
  id: string;
  status: JobStatus;
  price: number;
  tracking_url?: string;
  delivery_pin?: string;
  /** Who Chowdeck assigned, once it has: only what Chowdeck sent. */
  driver?: Rider;
  /** When the rider was assigned. */
  rider_at?: string;
  /** Each step Chowdeck reported, oldest first. */
  history?: { status: JobStatus; at: string }[];
  booked_at?: string;
  dropoff_address?: string;
  refunded?: number;
  failure?: string;
  needs_review?: boolean;
}

/** Uri booking the rider by itself: held for something to fix, trying Chowdeck again, gave up, or done. */
export interface AutoBooking {
  auto: {
    state: 'waiting' | 'retrying' | 'gave_up' | 'booked' | 'packing' | 'closed' | 'shop_booked' | string;
    /** why it is waiting: low_balance, no_address, no_phone, not_set_up */
    problem: string;
    tries: number;
    most_tries: number;
    next_at: string | null;
    /** what Chowdeck said, when it refused */
    error: string;
  } | null;
  /** kobo, only when the balance is the problem */
  balance?: number;
}

export const LIVE_JOB: JobStatus[] = ['booking', 'preparing', 'awaiting_pickup', 'in_transit'];

const http = () => UriHttpClient.getClient();

export const DeliveryService = {
  settings: async (): Promise<DeliverySettings> => (await http().get('/delivery/settings')).data,
  /** changes only the fields sent */
  saveSettings: async (body: Partial<DeliverySettings>): Promise<DeliverySettings> =>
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
  /** where Uri's own booking of this order's rider stands; `auto` is null when Uri never tried */
  auto: async (orderId: string): Promise<AutoBooking> => (await http().get(`/delivery/orders/${orderId}/auto`)).data,
  book: async (orderId: string): Promise<DeliveryJob> => (await http().post(`/delivery/orders/${orderId}/book`)).data,
  cancel: async (orderId: string): Promise<DeliveryJob> =>
    (await http().post(`/delivery/orders/${orderId}/cancel`, { reason: 'Cancelled by the business' })).data,
};
