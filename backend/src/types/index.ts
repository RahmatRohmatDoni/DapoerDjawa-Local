export type Role = 'admin' | 'owner';

export interface CurrentUserPayload {
  id: string;
  email: string;
  role: string;
}

/** Subset used by admin service to block status transitions */
export const ADMIN_TERMINAL_STATUSES = ['delivered', 'cancelled', 'refunded', 'returned'] as const;
/** Subset used by biteship webhooks to skip already-terminal orders */
export const BITESHIP_TERMINAL_STATUSES = ['delivered', 'cancelled', 'refunded', 'returned'] as const;
/** Subset used by payment webhooks - only truly final states where no further payment transitions make sense */
export const PAYMENT_TERMINAL_STATUSES = ['delivered', 'cancelled', 'refunded', 'returned'] as const;

// -- Shipping rate shape returned by ShippingService.getRates() --
export interface ShippingRate {
  id: string;
  code: string;
  name: string;
  cost: number;
  estimation: string;
}

// -- Midtrans types --
export interface MidtransVaNumber {
  bank: string;
  va_number: string;
}

export interface MidtransWebhookPayload {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
  transaction_status: string;
  payment_type: string;
  fraud_status?: string;
  va_numbers?: MidtransVaNumber[];
}

export interface MidtransSnapResponse {
  token: string;
  redirect_url: string;
  error_messages?: string[];
}

// -- Biteship types --
export interface BiteshipTrackingResponse {
  success: boolean;
  error?: string;
  history?: Array<{
    note: string;
    status: string;
    updated_at: string;
  }>;
}

export interface BiteshipWebhookPayload {
  event?: string;
  order_id?: string;
  status?: string;
  waybill_id?: string;
  courier_waybill_id?: string;
  courier?: {
    waybill_id?: string;
  };
}
