export interface HotelDetails {
  pool?: boolean;
  gym?: boolean;
  spa?: boolean;
  restaurant?: boolean;
  bar?: boolean;
  wifi?: boolean;
  parking?: boolean;
  roomService?: boolean;
  numberOfRooms: number;
  rating?: number;
  priceRange?: 'budget' | 'mid-range' | 'luxury';
  amenities?: string[];
  [key: string]: any; // Allow for custom additional properties
}

export interface Hotel {
  id: string;
  name: string;
  location: string;
  website?: string;
  phoneNumber?: string;
  details: HotelDetails;
  imageUrl?: string;
  description?: string;
}

export interface SearchFilters {
  location?: string;
  hasPool?: boolean;
  hasGym?: boolean;
  hasSpa?: boolean;
  priceRange?: 'budget' | 'mid-range' | 'luxury';
  minRooms?: number;
  maxRooms?: number;
}
