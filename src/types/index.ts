export interface Variation {
  id: string;
  name: string;
  price: number;
  image?: string;
}

export interface AddOn {
  id: string;
  name: string;
  price: number;
  category: string;
  quantity?: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  category: string;
  image?: string;
  popular?: boolean;
  available?: boolean;
  variations?: Variation[];
  addOns?: AddOn[];
  // Discount pricing fields
  discountPrice?: number;
  discountStartDate?: string;
  discountEndDate?: string;
  discountActive?: boolean;
  // Computed effective price (calculated in the app)
  effectivePrice?: number;
  isOnDiscount?: boolean;
  // Multi-flavor support
  maxFlavors?: number; // How many flavors customer can pick (parsed from description)
}

export interface CartItem extends MenuItem {
  quantity: number;
  selectedVariation?: Variation;
  selectedVariations?: Variation[]; // Support multiple flavors
  selectedAddOns?: AddOn[];
  totalPrice: number;
}

export interface OrderData {
  items: CartItem[];
  customerName: string;
  contactNumber: string;
  serviceType: 'dine-in' | 'pickup' | 'delivery';
  address?: string;
  pickupTime?: string;
  // Dine-in specific fields
  partySize?: number;
  dineInTime?: string;
  paymentMethod: 'gcash' | 'maya' | 'bank-transfer';
  referenceNumber?: string;
  total: number;
  notes?: string;
}

export type PaymentMethod = 'gcash' | 'maya' | 'bank-transfer';
export type ServiceType = 'dine-in' | 'pickup' | 'delivery';

// Site Settings Types
export interface SiteSetting {
  id: string;
  value: string;
  type: 'text' | 'image' | 'boolean' | 'number';
  description?: string;
  updated_at: string;
}

export interface DeliveryLocation {
  id: string;
  name: string;
  fee: number;
  active: boolean;
}

export interface SiteSettings {
  site_name: string;
  site_logo: string;
  site_description: string;
  store_hours: string;
  currency: string;
  currency_code: string;
  delivery_fee: number;
  free_delivery_enabled: boolean;
  free_delivery_threshold: number;
  delivery_locations: DeliveryLocation[];
}

// Welcome Page & Promo Slide Types
export interface WelcomeSlide {
  id: string;
  badge: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  tagline: string;
  image: string;
}

export interface WelcomePageConfig {
  tagline: string;
  buttonText: string;
  slideDuration: number;
  autoSlide: boolean;
  slides: WelcomeSlide[];
}

// Admin Orders Types
export type OrderStatus = 'pending' | 'preparing' | 'completed' | 'cancelled';

export interface AdminOrder {
  id: string;
  customerName: string;
  contactNumber: string;
  serviceType: 'dine-in' | 'pickup' | 'delivery';
  address?: string;
  landmark?: string;
  pickupTime?: string;
  paymentMethod: string;
  paymentSenderName?: string;
  paymentReferenceNumber?: string;
  total: number;
  items: CartItem[];
  notes?: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  // Delivery rider assignment
  riderName?: string;
  assignedAt?: string;
}

// Delivery Rider accounts (created by the owner in the admin dashboard)
export interface Rider {
  id: string;
  name: string;
  password: string;
  createdAt: string;
}

// Customer-facing announcement popup (e.g. "closed on Dec 25"), managed in admin
export type AnnouncementTone = 'info' | 'promo' | 'warning' | 'closed';

export interface Announcement {
  enabled: boolean;
  title: string;
  message: string;
  tone: AnnouncementTone;
  updatedAt: string;
}

// Upsell Items for Ordering & Admin Management
export interface UpsellItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image?: string;
  category?: string;
  active: boolean;
  sortOrder: number;
}


