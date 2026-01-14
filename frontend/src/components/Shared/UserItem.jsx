import React from 'react';
import { formatDistanceToNow } from 'date-fns';

const UserItem = ({ user, isCurrentUser }) => {
  const getStatusText = () => {
    if (user.status === 'online') return 'Online';
    
    try {
      if (!user.lastSeen) return 'Offline';
      
      const lastSeen = new Date(user.lastSeen);
      if (isNaN(lastSeen.getTime())) return 'Offline';
      
      return `Last seen ${formatDistanceToNow(lastSeen, { addSuffix: true })}`;
    } catch (error) {
      return 'Offline';
    }
  };

  return (
    <div className={`user-item ${isCurrentUser ? 'current' : ''}`}>
      <div className="user-avatar">
        <img 
          src={user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.username)}&background=4f46e5&color=fff`} 
          alt={user.username} 
          onError={(e) => {
            e.target.onerror = null;
            e.target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.username)}&background=4f46e5&color=fff`;
          }}
        />
        <div className={`status-indicator ${user.status}`}></div>
      </div>
      
      <div className="user-details">
        <span className="user-name">
          {user.username}
          {isCurrentUser && ' (You)'}
        </span>
        <span className={`user-status ${user.status}`}>
          {getStatusText()}
        </span>
      </div>
    </div>
  );
};

export default UserItem;