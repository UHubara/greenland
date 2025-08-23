# Hotel Search App

A modern React TypeScript application for searching and browsing hotels with a beautiful, responsive UI. The app includes mock MongoDB-like functionality that can easily be replaced with real database connections.

## Features

- **Hotel Search**: Search hotels by name or location
- **Advanced Filtering**: Filter by amenities, price range, room count, and more
- **Responsive Design**: Modern, mobile-friendly interface
- **Hotel Details**: Comprehensive hotel information including:
  - Name and location
  - Website links (when available)
  - Phone numbers
  - Customizable details format (pool, gym, spa, rooms, etc.)
- **Mock Data Service**: Simulates MongoDB operations for development

## Hotel Data Structure

Each hotel contains the following fields:

```typescript
interface Hotel {
  id: string;
  name: string;
  location: string;
  website?: string;
  phoneNumber?: string;
  details: HotelDetails;
  imageUrl?: string;
  description?: string;
}

interface HotelDetails {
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
  [key: string]: any; // Custom additional properties
}
```

## Getting Started

### Prerequisites

- Node.js (version 14 or higher)
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd hotel-search-app
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm start
```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

- `npm start` - Runs the app in development mode
- `npm build` - Builds the app for production
- `npm test` - Launches the test runner
- `npm eject` - Ejects from Create React App (one-way operation)

## Customizing Hotel Details Format

The hotel details format is fully customizable. You can modify the `formatDetails` function in `src/components/HotelCard.tsx` to control how hotel information is displayed:

```typescript
const formatDetails = (details: Hotel['details']) => {
  const detailItems = [];
  
  // Add your custom logic here
  if (details.pool) detailItems.push({ label: 'Pool', value: 'Available' });
  if (details.gym) detailItems.push({ label: 'Gym', value: 'Available' });
  
  // Add custom properties
  if (details.customProperty) {
    detailItems.push({ label: 'Custom Label', value: details.customProperty });
  }
  
  return detailItems;
};
```

## Adding New Hotels

You can add new hotels by modifying the `mockHotels` array in `src/data/mockHotels.ts`:

```typescript
{
  id: '9',
  name: 'New Hotel Name',
  location: 'City, State',
  website: 'https://example.com',
  phoneNumber: '+1 (555) 000-0000',
  details: {
    pool: true,
    gym: false,
    numberOfRooms: 100,
    // ... other details
  }
}
```

## Replacing Mock Service with Real MongoDB

The app uses a `MockHotelService` class that simulates MongoDB operations. To connect to a real MongoDB database:

1. Replace the mock service with real database calls
2. Update the service methods to use MongoDB queries
3. The interface remains the same, so no component changes are needed

Example MongoDB integration:

```typescript
import { MongoClient } from 'mongodb';

export class RealHotelService {
  private client: MongoClient;
  
  async searchHotels(query: string, filters?: any): Promise<Hotel[]> {
    const collection = this.client.db('hotels').collection('hotels');
    // Implement real MongoDB queries here
    return await collection.find({ /* your query */ }).toArray();
  }
}
```

## Project Structure

```
src/
├── components/          # React components
│   ├── HotelCard.tsx   # Individual hotel display
│   └── SearchBar.tsx   # Search and filter interface
├── data/               # Data and services
│   └── mockHotels.ts   # Mock hotel data and service
├── types/              # TypeScript interfaces
│   └── hotel.ts        # Hotel data types
├── App.tsx             # Main application component
├── index.tsx           # Application entry point
└── index.css           # Global styles
```

## Technologies Used

- **React 18** - Modern React with hooks
- **TypeScript** - Type-safe JavaScript
- **CSS3** - Modern styling with CSS Grid and Flexbox
- **Mock Service Pattern** - Simulated database operations

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is open source and available under the [MIT License](LICENSE).