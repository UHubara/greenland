import React from 'react';
import { Hotel } from '../types/hotel';

interface HotelCardProps {
  hotel: Hotel;
}

const HotelCard: React.FC<HotelCardProps> = ({ hotel }) => {
  const formatDetails = (details: Hotel['details']) => {
    const detailItems = [];
    
    // Add basic amenities
    if (details.pool) detailItems.push({ label: 'Pool', value: 'Available' });
    if (details.gym) detailItems.push({ label: 'Gym', value: 'Available' });
    if (details.spa) detailItems.push({ label: 'Spa', value: 'Available' });
    if (details.restaurant) detailItems.push({ label: 'Restaurant', value: 'Available' });
    if (details.bar) detailItems.push({ label: 'Bar', value: 'Available' });
    if (details.wifi) detailItems.push({ label: 'WiFi', value: 'Free' });
    if (details.parking) detailItems.push({ label: 'Parking', value: 'Available' });
    if (details.roomService) detailItems.push({ label: 'Room Service', value: '24/7' });
    
    // Add room count
    detailItems.push({ label: 'Rooms', value: details.numberOfRooms.toString() });
    
    // Add rating if available
    if (details.rating) {
      detailItems.push({ label: 'Rating', value: `${details.rating}/5` });
    }
    
    // Add price range if available
    if (details.priceRange) {
      detailItems.push({ label: 'Price Range', value: details.priceRange });
    }
    
    // Add custom amenities if available
    if (details.amenities && details.amenities.length > 0) {
      detailItems.push({ label: 'Special Amenities', value: details.amenities.join(', ') });
    }
    
    return detailItems;
  };

  const detailItems = formatDetails(hotel.details);

  return (
    <div className="hotel-card">
      {hotel.imageUrl && (
        <img 
          src={hotel.imageUrl} 
          alt={hotel.name}
          style={{ 
            width: '100%', 
            height: '200px', 
            objectFit: 'cover', 
            borderRadius: '15px',
            marginBottom: '20px'
          }}
        />
      )}
      
      <h3 className="hotel-name">{hotel.name}</h3>
      
      <div className="hotel-location">
        📍 {hotel.location}
      </div>
      
      {hotel.description && (
        <p style={{ color: '#4a5568', marginBottom: '20px', lineHeight: '1.6' }}>
          {hotel.description}
        </p>
      )}
      
      <div className="hotel-details">
        {detailItems.map((item, index) => (
          <div key={index} className="detail-item">
            <span className="detail-label">{item.label}:</span>
            <span className="detail-value">{item.value}</span>
          </div>
        ))}
      </div>
      
      <div className="hotel-actions">
        {hotel.website && (
          <a 
            href={hotel.website} 
            target="_blank" 
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            🌐 Visit Website
          </a>
        )}
        
        {hotel.phoneNumber && (
          <a 
            href={`tel:${hotel.phoneNumber}`}
            className="btn btn-secondary"
          >
            📞 Call Hotel
          </a>
        )}
      </div>
    </div>
  );
};

export default HotelCard;
