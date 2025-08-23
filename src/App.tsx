import React, { useState, useEffect, useCallback, useMemo } from 'react';
import SearchBar from './components/SearchBar';
import HotelCard from './components/HotelCard';
import { Hotel, SearchFilters } from './types/hotel';
import { MockHotelService } from './data/mockHotels';

const App: React.FC = () => {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [filteredHotels, setFilteredHotels] = useState<Hotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchPerformed, setSearchPerformed] = useState(false);

  const hotelService = useMemo(() => new MockHotelService(), []);

  const loadAllHotels = useCallback(async () => {
    setLoading(true);
    try {
      const allHotels = await hotelService.getAllHotels();
      setHotels(allHotels);
      setFilteredHotels(allHotels);
    } catch (error) {
      console.error('Error loading hotels:', error);
    } finally {
      setLoading(false);
    }
  }, [hotelService]);

  useEffect(() => {
    loadAllHotels();
  }, [loadAllHotels]);

  const handleSearch = async (query: string, filters: SearchFilters) => {
    setLoading(true);
    try {
      const results = await hotelService.searchHotels(query, filters);
      setFilteredHotels(results);
      setSearchPerformed(true);
    } catch (error) {
      console.error('Error searching hotels:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setFilteredHotels(hotels);
    setSearchPerformed(false);
  };

  const renderHotels = () => {
    if (loading) {
      return <div className="loading">🔍 Searching for hotels...</div>;
    }

    if (filteredHotels.length === 0) {
      if (searchPerformed) {
        return <div className="no-results">😔 No hotels found matching your criteria. Try adjusting your search.</div>;
      } else {
        return <div className="no-results">🏨 No hotels available at the moment.</div>;
      }
    }

    return (
      <div className="hotels-grid">
        {filteredHotels.map((hotel) => (
          <HotelCard key={hotel.id} hotel={hotel} />
        ))}
      </div>
    );
  };

  return (
    <div className="container">
      <header style={{ 
        textAlign: 'center', 
        marginBottom: '30px',
        color: 'white'
      }}>
        <h1 style={{ 
          fontSize: '3rem', 
          fontWeight: '700', 
          marginBottom: '10px',
          textShadow: '0 4px 8px rgba(0,0,0,0.3)',
          background: 'linear-gradient(135deg, #ffffff 0%, #e0f2e1 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text'
        }}>
          GREENLAND
        </h1>
        <p style={{ 
          fontFamily: 'cursive',
          fontSize: '1.2rem', 
          opacity: '0.95',
          textShadow: '0 2px 4px rgba(0,0,0,0.3)',
          color: '#f0fdf4'
        }}>
          Find your perfect stay from our curated collection of hotels
        </p>
      </header>

      <SearchBar onSearch={handleSearch} onClear={handleClear} />
      
      {renderHotels()}
      
      {!loading && filteredHotels.length > 0 && (
        <div style={{ 
          textAlign: 'center', 
          marginTop: '40px', 
          color: 'white',
          opacity: '0.9'
        }}>
          <p>Found {filteredHotels.length} hotel{filteredHotels.length !== 1 ? 's' : ''}</p>
        </div>
      )}
    </div>
  );
};

export default App;
