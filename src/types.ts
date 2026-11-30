export type Role = 'admin' | 'auditor' | 'technician';

export interface User { id: number; username: string; role: Role; is_active: boolean; date_joined: string; last_login: string | null }

export interface Pallet {
  id: number; number: string; barcode: string; product_name: string; quantity: number;
  location: string | null; loaded_at: string; loaded_by: string | null;
}

export interface Cell {
  code: string; column: string; row: number; is_transfer_point: boolean;
  state: 'free' | 'occupied' | 'transfer'; pallet: Pallet | null;
}

export interface Warehouse {
  locations: Cell[]; summary: { capacity: number; occupied: number; free: number }; generated_at: string;
}

export interface Shuttle { identifier: string; status: string; status_display: string; battery_percent: number; updated_at: string }

export interface HistoryPoint { date: string; occupied: number | null; free: number | null; capacity: number; source: string }

export interface StockEvent {
  id: number; action: 'load' | 'unload'; pallet_number: string; barcode: string; product_name: string;
  quantity: number; location_code: string; performed_by_username: string; created_at: string;
}

export interface Dashboard {
  current: { capacity: number; occupied: number; free: number; occupancy_percent: number; total_units: number };
  history: HistoryPoint[]; oldest_pallet: Pallet | null; pallets: Pallet[]; recent_events: StockEvent[]; shuttle: Shuttle | null;
}
