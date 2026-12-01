export interface UserProfile {
  uid: string;
  displayName?: string;
  phoneNumber: string;
  photoURL?: string;
  userType: 'buyer' | 'seller';
  createdAt: any;
}

export interface Business {
  id: string;
  name: string;
  category: string;
  description: string;
  address?: string;
  rt?: string;
  rw?: string;
  whatsapp: string;
  price?: string;
  photoURL?: string;
  jamBuka?: string;
  jamTutup?: string;
  alamat?: string;
  kelurahan?: string | null;
  patokan?: string;
  linkMaps?: string;
  latitude?: number | null;
  longitude?: number | null;
  ownerId: string;
  rating: number;
  reviewCount: number;
  status: 'active' | 'archived' | 'pending' | 'rejected' | 'awaiting_payment';
  rejection_reason?: string;
  last_payment_date?: string;
  approved_at?: string | null;
  registrant_name?: string;
  registrant_phone?: string;
  createdAt: any;
  updatedAt: any;
}

export interface Promo {
  id: string;
  businessId: string;
  content: string;
  photoURL?: string;
  expiresAt: any;
  createdAt: any;
}

export interface Review {
  id: string;
  businessId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: any;
}

export type Category = 
  | 'Makanan & Minuman'
  | 'Jasa Tukang'
  | 'Fashion & Jahit'
  | 'Pulsa & Digital'
  | 'Kebutuhan Rumah'
  | 'Lainnya';

export const CATEGORIES: Category[] = [
  'Makanan & Minuman',
  'Jasa Tukang',
  'Fashion & Jahit',
  'Pulsa & Digital',
  'Kebutuhan Rumah',
  'Lainnya'
];
