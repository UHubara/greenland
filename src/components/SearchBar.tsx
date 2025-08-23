import React, { useState } from 'react';
import { SearchFilters } from '../types/hotel';

interface SearchBarProps {
  onSearch: (query: string, filters: SearchFilters) => void;
  onClear: () => void;
}

const SearchBar: React.FC<SearchBarProps> = ({ onSearch, onClear }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<SearchFilters>({});

  const handleSearch = () => {
    if (searchQuery.trim() || Object.keys(filters).length > 0) {
      onSearch(searchQuery.trim(), filters);
    }
  };

  const handleClear = () => {
    setSearchQuery('');
    setFilters({});
    onClear();
  };

  const handleFilterChange = (key: keyof SearchFilters, value: any) => {
    setFilters(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSearch();
    }
  };

  return (
    <div className="search-container">
      <div style={{ display: 'flex', gap: '15px', marginBottom: '20px' }}>
        <input
          type="text"
          className="search-input"
          placeholder="Search hotels by name or location..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyPress={handleKeyPress}
        />
        <button 
          className="btn btn-primary" 
          onClick={handleSearch}
          style={{ whiteSpace: 'nowrap' }}
        >
          🔍 Search
        </button>
        <button 
          className="btn btn-secondary" 
          onClick={handleClear}
          style={{ whiteSpace: 'nowrap' }}
        >
          🗑️ Clear
        </button>
      </div>

      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <button
          className="btn btn-secondary"
          onClick={() => setShowFilters(!showFilters)}
          style={{ fontSize: '14px' }}
        >
          {showFilters ? '🔽 Hide Filters' : '🔼 Show Filters'}
        </button>
      </div>

      {showFilters && (
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
          gap: '20px',
          padding: '20px',
          backgroundColor: '#f8fafc',
          borderRadius: '15px',
          border: '1px solid #e2e8f0'
        }}>
          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#4a5568' }}>
              Location
            </label>
            <input
              type="text"
              placeholder="City, State"
              value={filters.location || ''}
              onChange={(e) => handleFilterChange('location', e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#4a5568' }}>
              Price Range
            </label>
            <select
              value={filters.priceRange || ''}
              onChange={(e) => handleFilterChange('priceRange', e.target.value || undefined)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '14px'
              }}
            >
              <option value="">Any Price</option>
              <option value="budget">Budget</option>
              <option value="mid-range">Mid-Range</option>
              <option value="luxury">Luxury</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#4a5568' }}>
              Min Rooms
            </label>
            <input
              type="number"
              placeholder="Min rooms"
              value={filters.minRooms || ''}
              onChange={(e) => handleFilterChange('minRooms', e.target.value ? parseInt(e.target.value) : undefined)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#4a5568' }}>
              Max Rooms
            </label>
            <input
              type="number"
              placeholder="Max rooms"
              value={filters.maxRooms || ''}
              onChange={(e) => handleFilterChange('maxRooms', e.target.value ? parseInt(e.target.value) : undefined)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                fontSize: '14px'
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <label style={{ fontWeight: '600', color: '#4a5568' }}>Amenities</label>
            <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px' }}>
                <input
                  type="checkbox"
                  checked={filters.hasPool || false}
                  onChange={(e) => handleFilterChange('hasPool', e.target.checked)}
                />
                Pool
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px' }}>
                <input
                  type="checkbox"
                  checked={filters.hasGym || false}
                  onChange={(e) => handleFilterChange('hasGym', e.target.checked)}
                />
                Gym
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '14px' }}>
                <input
                  type="checkbox"
                  checked={filters.hasSpa || false}
                  onChange={(e) => handleFilterChange('hasSpa', e.target.checked)}
                />
                Spa
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchBar;
