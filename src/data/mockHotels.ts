import { Hotel } from '../types/hotel';

export const mockHotels: Hotel[] = [
  {
    id: '1',
    name: 'Grand Plaza Hotel',
    location: 'New York, NY',
    website: 'https://grandplazahotel.com',
    phoneNumber: '+1 (555) 123-4567',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400',
    description: 'Luxury hotel in the heart of Manhattan with stunning city views.',
    details: {
      pool: true,
      gym: true,
      spa: true,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: true,
      numberOfRooms: 250,
      rating: 4.8,
      priceRange: 'luxury',
      amenities: ['Concierge Service', 'Valet Parking', 'Business Center', 'Rooftop Bar']
    }
  },
  {
    id: '2',
    name: 'Seaside Resort & Spa',
    location: 'Miami Beach, FL',
    website: 'https://seasideresort.com',
    phoneNumber: '+1 (555) 987-6543',
    imageUrl: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=400',
    description: 'Beachfront resort with private beach access and tropical gardens.',
    details: {
      pool: true,
      gym: true,
      spa: true,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: true,
      numberOfRooms: 180,
      rating: 4.6,
      priceRange: 'luxury',
      amenities: ['Private Beach', 'Water Sports', 'Kids Club', 'Beach Bar']
    }
  },
  {
    id: '3',
    name: 'Mountain View Lodge',
    location: 'Aspen, CO',
    website: 'https://mountainviewlodge.com',
    phoneNumber: '+1 (555) 456-7890',
    imageUrl: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=400',
    description: 'Cozy mountain lodge with ski-in/ski-out access and rustic charm.',
    details: {
      pool: false,
      gym: true,
      spa: false,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: false,
      numberOfRooms: 45,
      rating: 4.4,
      priceRange: 'mid-range',
      amenities: ['Ski Storage', 'Fireplace', 'Mountain Views', 'Hiking Trails']
    }
  },
  {
    id: '4',
    name: 'Urban Boutique Hotel',
    location: 'San Francisco, CA',
    website: 'https://urbanboutique.com',
    phoneNumber: '+1 (555) 321-0987',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400',
    description: 'Modern boutique hotel in the trendy Mission District.',
    details: {
      pool: false,
      gym: true,
      spa: false,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: false,
      roomService: false,
      numberOfRooms: 75,
      rating: 4.2,
      priceRange: 'mid-range',
      amenities: ['Art Gallery', 'Rooftop Garden', 'Local Tours', 'Bike Rentals']
    }
  },
  {
    id: '5',
    name: 'Budget Inn Express',
    location: 'Las Vegas, NV',
    phoneNumber: '+1 (555) 654-3210',
    imageUrl: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=400',
    description: 'Affordable accommodation near the Strip with basic amenities.',
    details: {
      pool: true,
      gym: false,
      spa: false,
      restaurant: false,
      bar: false,
      wifi: true,
      parking: true,
      roomService: false,
      numberOfRooms: 120,
      rating: 3.8,
      priceRange: 'budget',
      amenities: ['Free Breakfast', 'Shuttle Service', '24/7 Front Desk']
    }
  },
  {
    id: '6',
    name: 'Historic Grand Hotel',
    location: 'Charleston, SC',
    website: 'https://historicgrand.com',
    phoneNumber: '+1 (555) 789-0123',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400',
    description: 'Restored 19th-century hotel with southern charm and elegance.',
    details: {
      pool: true,
      gym: true,
      spa: true,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: true,
      numberOfRooms: 95,
      rating: 4.7,
      priceRange: 'luxury',
      amenities: ['Historic Tours', 'Garden Tea Service', 'Antique Furnishings', 'Courtyard']
    }
  },
  {
    id: '7',
    name: 'Tech Hub Hotel',
    location: 'Austin, TX',
    website: 'https://techhubhotel.com',
    phoneNumber: '+1 (555) 234-5678',
    imageUrl: 'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=400',
    description: 'Modern hotel designed for tech professionals with coworking spaces.',
    details: {
      pool: false,
      gym: true,
      spa: false,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: false,
      numberOfRooms: 60,
      rating: 4.3,
      priceRange: 'mid-range',
      amenities: ['Coworking Space', 'Tech Support', 'Meeting Rooms', 'High-Speed Internet']
    }
  },
  {
    id: '8',
    name: 'Desert Oasis Resort',
    location: 'Phoenix, AZ',
    website: 'https://desertoasis.com',
    phoneNumber: '+1 (555) 876-5432',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=400',
    description: 'Luxury desert resort with golf course and spa facilities.',
    details: {
      pool: true,
      gym: true,
      spa: true,
      restaurant: true,
      bar: true,
      wifi: true,
      parking: true,
      roomService: true,
      numberOfRooms: 200,
      rating: 4.5,
      priceRange: 'luxury',
      amenities: ['Golf Course', 'Tennis Courts', 'Desert Tours', 'Poolside Cabanas']
    }
  }
];

// Mock MongoDB-like service functions
export class MockHotelService {
  private hotels: Hotel[] = mockHotels;

  async getAllHotels(): Promise<Hotel[]> {
    // Simulate async database call
    return new Promise((resolve) => {
      setTimeout(() => resolve([...this.hotels]), 300);
    });
  }

  async searchHotels(query: string, filters?: any): Promise<Hotel[]> {
    return new Promise((resolve) => {
      setTimeout(() => {
        let results = this.hotels.filter(hotel => {
          const matchesQuery = !query || 
            hotel.name.toLowerCase().includes(query.toLowerCase()) ||
            hotel.location.toLowerCase().includes(query.toLowerCase());
          
          if (!matchesQuery) return false;
          
          if (filters) {
            if (filters.location && !hotel.location.toLowerCase().includes(filters.location.toLowerCase())) {
              return false;
            }
            if (filters.hasPool && !hotel.details.pool) return false;
            if (filters.hasGym && !hotel.details.gym) return false;
            if (filters.hasSpa && !hotel.details.spa) return false;
            if (filters.priceRange && hotel.details.priceRange !== filters.priceRange) return false;
            if (filters.minRooms && hotel.details.numberOfRooms < filters.minRooms) return false;
            if (filters.maxRooms && hotel.details.numberOfRooms > filters.maxRooms) return false;
          }
          
          return true;
        });
        
        resolve(results);
      }, 500);
    });
  }

  async getHotelById(id: string): Promise<Hotel | null> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const hotel = this.hotels.find(h => h.id === id);
        resolve(hotel || null);
      }, 200);
    });
  }

  async addHotel(hotel: Omit<Hotel, 'id'>): Promise<Hotel> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const newHotel: Hotel = {
          ...hotel,
          id: Date.now().toString()
        };
        this.hotels.push(newHotel);
        resolve(newHotel);
      }, 300);
    });
  }

  async updateHotel(id: string, updates: Partial<Hotel>): Promise<Hotel | null> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const index = this.hotels.findIndex(h => h.id === id);
        if (index === -1) {
          resolve(null);
          return;
        }
        
        this.hotels[index] = { ...this.hotels[index], ...updates };
        resolve(this.hotels[index]);
      }, 300);
    });
  }

  async deleteHotel(id: string): Promise<boolean> {
    return new Promise((resolve) => {
      setTimeout(() => {
        const index = this.hotels.findIndex(h => h.id === id);
        if (index === -1) {
          resolve(false);
          return;
        }
        
        this.hotels.splice(index, 1);
        resolve(true);
      }, 300);
    });
  }
}
